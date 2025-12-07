// Константы игры
const CANVAS_SIZE = 800;
const INTERSECTION_SIZE = 200;
const ROAD_WIDTH = 100;
const LANE_WIDTH = 25;
const CAR_SIZE = 20;
const HOUSE_SIZE = (CANVAS_SIZE - ROAD_WIDTH) / 2; // Размер дома (квадрат)

// Направления
const DIRECTION = {
    TOP: 0,
    RIGHT: 1,
    BOTTOM: 2,
    LEFT: 3
};

// Состояния светофора
const TRAFFIC_LIGHT = {
    RED: 0,
    YELLOW: 1,
    GREEN: 2
};

// Типы машин (расширенный список)
const CAR_TYPE = {
    NORMAL: { speed: 1.5, color: '#71717a', width: 20, length: 24, roofColor: null }, // Серый прямоугольник
    TAXI:   { speed: 1.6, color: '#fbbf24', width: 20, length: 24, roofColor: null }, // Желтый прямоугольник
    SPORTS: { speed: 2.2, color: '#ef4444', width: 18, length: 22, roofColor: null }, // Красный, поменьше
    TRUCK:  { speed: 1.0, color: '#475569', width: 24, length: 38, roofColor: null }, // Длинный грузовик
    VAN:    { speed: 1.2, color: '#3b82f6', width: 22, length: 22, roofColor: null }, // Квадратный фургон
    MINI:   { speed: 1.4, color: '#10b981', width: 16, length: 16, roofColor: null }  // Маленький квадрат
};

// События
const EVENTS = {
    NONE: 'none',
    SLOW_TRAFFIC: 'slow_traffic',
    DARKNESS: 'darkness',
    INVERSION: 'inversion',
    FOG: 'fog',
    ACCELERATION: 'acceleration',
    EMERGENCY: 'emergency',
    DOUBLE_TRAFFIC: 'double_traffic',
    GHOST_WAVES: 'ghost_waves',
    WHIRL: 'whirl',
    COLOR_BLINDNESS: 'color_blindness'
};

// Игровое состояние
let gameState = {
    running: false,
    lives: 3,
    score: 0,
    multiplier: 1.0,
    timeWithoutAccident: 0,
    currentEvent: EVENTS.NONE,
    eventTime: 0,
    eventDuration: 0,
    lastEventTime: 0,
    gameStartTime: 0, // Для увеличения скорости
    nextEventTime: 0 // Для таймера
};

// Светофоры (W/A/S/D -> TOP/LEFT/RIGHT/BOTTOM)
let trafficLights = {
    [DIRECTION.TOP]: { state: TRAFFIC_LIGHT.RED, yellowTime: 0 },
    [DIRECTION.LEFT]: { state: TRAFFIC_LIGHT.RED, yellowTime: 0 },
    [DIRECTION.RIGHT]: { state: TRAFFIC_LIGHT.RED, yellowTime: 0 },
    [DIRECTION.BOTTOM]: { state: TRAFFIC_LIGHT.RED, yellowTime: 0 }
};

// Машины
let cars = [];
let lastCarSpawn = {
    [DIRECTION.TOP]: 0,
    [DIRECTION.LEFT]: 0,
    [DIRECTION.RIGHT]: 0,
    [DIRECTION.BOTTOM]: 0
};

// Система частиц
let particles = [];

// Уровни настроения водителей
const MOOD_LEVEL = {
    HAPPY: 1,      // Добрый
    SLEEPY: 2,     // Спящий
    CRYING: 3,     // Плачущий
    ANGRY: 4       // Злой
};

const MOOD_EMOJIS = {
    [MOOD_LEVEL.HAPPY]: '😊',
    [MOOD_LEVEL.SLEEPY]: '😴',
    [MOOD_LEVEL.CRYING]: '😢',
    [MOOD_LEVEL.ANGRY]: '😠'
};

const MOOD_NAMES = {
    [MOOD_LEVEL.HAPPY]: 'Добрый',
    [MOOD_LEVEL.SLEEPY]: 'Спящий',
    [MOOD_LEVEL.CRYING]: 'Плачущий',
    [MOOD_LEVEL.ANGRY]: 'Злой'
};

// Canvas
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
canvas.width = CANVAS_SIZE;
canvas.height = CANVAS_SIZE;

// Система зума и панорамирования
let camera = {
    x: 0,
    y: 0,
    zoom: 1.0,
    minZoom: 0.5,
    maxZoom: 2.0
};

let isDragging = false;
let dragStart = { x: 0, y: 0 };

// Центр перекрёстка
const centerX = CANVAS_SIZE / 2;
const centerY = CANVAS_SIZE / 2;

// Инициализация
function init() {
    // Начальное состояние светофоров
    trafficLights[DIRECTION.TOP].state = TRAFFIC_LIGHT.GREEN;
    
    // Управление клавиатурой
    document.addEventListener('keydown', handleKeyPress);
    
    // Зум колесиком мыши
    canvas.addEventListener('wheel', handleWheel, { passive: false });
    
    // Панорамирование мышью
    canvas.addEventListener('mousedown', handleMouseDown);
    canvas.addEventListener('mousemove', handleMouseMove);
    canvas.addEventListener('mouseup', handleMouseUp);
    canvas.addEventListener('mouseleave', handleMouseUp);
    
    // Начало игры
    document.getElementById('startScreen').classList.remove('hidden');
}

// Обработка колесика мыши для зума
function handleWheel(e) {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.1 : 0.1;
    camera.zoom = Math.max(camera.minZoom, Math.min(camera.maxZoom, camera.zoom + delta));
}

// Обработка панорамирования и кликов
function handleMouseDown(e) {
    const rect = canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;
    
    // Перевод экранных координат в мировые
    // Формула: World = (Screen - Center - Pan) / Zoom + Center
    // Где Center = CANVAS_SIZE / 2
    
    const worldX = ((clickX - CANVAS_SIZE/2 - camera.x) / camera.zoom) + CANVAS_SIZE/2;
    const worldY = ((clickY - CANVAS_SIZE/2 - camera.y) / camera.zoom) + CANVAS_SIZE/2;
    
    // Проверка клика по светофорам (работает всегда, даже если игра не запущена)
    if (checkTrafficLightClick(worldX, worldY)) {
        return; // Если кликнули по светофору, не начинаем драг
    }

    isDragging = true;
    dragStart.x = clickX;
    dragStart.y = clickY;
}

// Проверка клика по светофору
function checkTrafficLightClick(x, y) {
    const roadCenterX = HOUSE_SIZE + ROAD_WIDTH / 2;
    const roadCenterY = HOUSE_SIZE + ROAD_WIDTH / 2;
    const hitRadius = 50; // Увеличенный радиус зоны клика для удобства
    
    // Координаты светофоров (те же, что в drawTrafficLights)
    const positions = {
        [DIRECTION.TOP]: { x: roadCenterX - 40, y: roadCenterY - INTERSECTION_SIZE / 2 - 5 },
        [DIRECTION.RIGHT]: { x: roadCenterX + INTERSECTION_SIZE / 2 + 5, y: roadCenterY - 40 },
        [DIRECTION.BOTTOM]: { x: roadCenterX + 40, y: roadCenterY + INTERSECTION_SIZE / 2 + 5 },
        [DIRECTION.LEFT]: { x: roadCenterX - INTERSECTION_SIZE / 2 - 5, y: roadCenterY + 40 }
    };
    
    for (let dir = 0; dir < 4; dir++) {
        const pos = positions[dir];
        const dx = x - pos.x;
        const dy = y - pos.y;
        const dist = Math.sqrt(dx*dx + dy*dy);
        
        if (dist < hitRadius) {
            toggleTrafficLight(dir);
            return true;
        }
    }
    return false;
}

function handleMouseMove(e) {
    if (!isDragging) return;
    const rect = canvas.getBoundingClientRect();
    const currentX = e.clientX - rect.left;
    const currentY = e.clientY - rect.top;
    
    camera.x += (currentX - dragStart.x) / camera.zoom;
    camera.y += (currentY - dragStart.y) / camera.zoom;
    
    dragStart.x = currentX;
    dragStart.y = currentY;
}

function handleMouseUp() {
    isDragging = false;
}

// Обработка нажатий клавиш
function handleKeyPress(e) {
    if (!gameState.running) return;
    
    const code = e.code;
    let direction = null;
    
    switch(code) {
        case 'KeyW': direction = DIRECTION.TOP; break;
        case 'KeyA': direction = DIRECTION.LEFT; break;
        case 'KeyD': direction = DIRECTION.RIGHT; break;
        case 'KeyS': direction = DIRECTION.BOTTOM; break;
    }
    
    if (direction !== null) {
        toggleTrafficLight(direction);
    }
}

// Переключение светофора (только красный/зелёный)
function toggleTrafficLight(direction) {
    // Проверяем, что направление валидно
    if (direction < 0 || direction > 3) return;
    
    const light = trafficLights[direction];
    if (!light) return;
    
    if (light.state === TRAFFIC_LIGHT.RED) {
        light.state = TRAFFIC_LIGHT.GREEN;
    } else if (light.state === TRAFFIC_LIGHT.GREEN) {
        light.state = TRAFFIC_LIGHT.RED;
    }
    // Убираем жёлтый - переключаемся напрямую между красным и зелёным
    
    // Обновляем цвета кнопок
    updateButtonColors();
}

// Создание машины
function createCar(direction) {
    const carType = getRandomCarType();
    
    // Логика полос: машины занимают только определенные полосы в зависимости от направления
    let availableLanes = [];
    switch(direction) {
        case DIRECTION.TOP: // Сверху вниз - две левые полосы (0, 1)
            availableLanes = [0, 1];
            break;
        case DIRECTION.BOTTOM: // Снизу вверх - две правые полосы (2, 3)
            availableLanes = [2, 3];
            break;
        case DIRECTION.LEFT: // Слева направо - две нижние полосы (2, 3)
            availableLanes = [2, 3];
            break;
        case DIRECTION.RIGHT: // Справа налево - две верхние полосы (0, 1)
            availableLanes = [0, 1];
            break;
    }
    
    // Проверяем, какие полосы уже заняты машинами в этом направлении
    // Проверяем ВСЮ дорогу, а не только зону спавна
    const occupiedLanes = new Set();
    const roadCenterX = HOUSE_SIZE + ROAD_WIDTH / 2;
    const roadCenterY = HOUSE_SIZE + ROAD_WIDTH / 2;
    
    for (const car of cars) {
        if (car.direction === direction) {
            // Проверяем, находится ли машина на дороге (не вышла за пределы)
            let isOnRoad = false;
            
            switch(direction) {
                case DIRECTION.TOP:
                case DIRECTION.BOTTOM:
                    // Для вертикальных дорог проверяем X координату (должна быть в пределах дороги)
                    const roadLeft = HOUSE_SIZE;
                    const roadRight = HOUSE_SIZE + ROAD_WIDTH;
                    isOnRoad = car.x >= roadLeft && car.x <= roadRight && 
                               car.y >= -50 && car.y <= CANVAS_SIZE + 50;
                    break;
                case DIRECTION.LEFT:
                case DIRECTION.RIGHT:
                    // Для горизонтальных дорог проверяем Y координату
                    const roadTop = HOUSE_SIZE;
                    const roadBottom = HOUSE_SIZE + ROAD_WIDTH;
                    isOnRoad = car.y >= roadTop && car.y <= roadBottom && 
                               car.x >= -50 && car.x <= CANVAS_SIZE + 50;
                    break;
            }
            
            if (isOnRoad) {
                // Проверяем точное положение машины на полосе
                // Вычисляем ожидаемую позицию машины на её полосе
                const expectedLaneOffset = (car.lane - 1.5) * LANE_WIDTH;
                let actualLaneOffset = 0;
                let isOnCorrectLane = false;
                
                switch(direction) {
                    case DIRECTION.TOP:
                    case DIRECTION.BOTTOM:
                        actualLaneOffset = car.x - roadCenterX;
                        isOnCorrectLane = Math.abs(actualLaneOffset - expectedLaneOffset) < LANE_WIDTH / 2;
                        break;
                    case DIRECTION.LEFT:
                    case DIRECTION.RIGHT:
                        actualLaneOffset = car.y - roadCenterY;
                        isOnCorrectLane = Math.abs(actualLaneOffset - expectedLaneOffset) < LANE_WIDTH / 2;
                        break;
                }
                
                // Если машина находится на своей полосе, считаем полосу занятой
                if (isOnCorrectLane) {
                    occupiedLanes.add(car.lane);
                }
            }
        }
    }
    
    // Фильтруем доступные полосы, исключая занятые
    const freeLanes = availableLanes.filter(lane => !occupiedLanes.has(lane));
    
    // Если все полосы заняты, возвращаем null (не создаем машину)
    if (freeLanes.length === 0) {
        return null;
    }
    
    // Выбираем случайную свободную полосу
    const lane = freeLanes[Math.floor(Math.random() * freeLanes.length)];
    
    let x, y, targetX, targetY;
    // Точное позиционирование по центру полосы
    // Полосы: -1.5, -0.5, 0.5, 1.5 (относительно центра дороги)
    // Каждая полоса шириной LANE_WIDTH, центр полосы = (lane - 1.5) * LANE_WIDTH
    const laneOffset = (lane - 1.5) * LANE_WIDTH;
    
    // Используем длину машины для корректного спавна за пределами экрана
    const spawnOffset = carType.length + 10;

    switch(direction) {
        case DIRECTION.TOP:
            x = roadCenterX + laneOffset;
            y = -spawnOffset;
            targetX = roadCenterX + laneOffset;
            targetY = CANVAS_SIZE + spawnOffset;
            break;
        case DIRECTION.RIGHT:
            x = CANVAS_SIZE + spawnOffset;
            y = roadCenterY + laneOffset;
            targetX = -spawnOffset;
            targetY = roadCenterY + laneOffset;
            break;
        case DIRECTION.BOTTOM:
            x = roadCenterX + laneOffset;
            y = CANVAS_SIZE + spawnOffset;
            targetX = roadCenterX + laneOffset;
            targetY = -spawnOffset;
            break;
        case DIRECTION.LEFT:
            x = -spawnOffset;
            y = roadCenterY + laneOffset;
            targetX = CANVAS_SIZE + spawnOffset;
            targetY = roadCenterY + laneOffset;
            break;
    }
    
    // Настроение только у некоторых машин (40% машин)
    const hasMood = Math.random() < 0.4;
    // Изначально от 1 до 3 уровня
    const initialMood = hasMood ? Math.floor(Math.random() * 3) + 1 : null;
    
    return {
        x, y,
        targetX, targetY,
        direction,
        lane,
        type: carType,
        speed: carType.speed,
        color: carType.color,
        roofColor: carType.roofColor,
        width: carType.width,   // Ширина
        length: carType.length, // Длина
        size: (carType.width + carType.length) / 2, // Средний размер для коллизий и частиц
        isEmergency: false,
        isGhost: false,
        whirlOffset: 0,
        whirlSpeed: Math.random() * 0.1 + 0.05,
        mood: initialMood, // Уровень настроения (1-4)
        moodTime: 0, // Время с последнего изменения настроения
        waitTime: 0, // Время ожидания на светофоре
        isWaiting: false,
        kamikazeTime: 0, // Время до камикадзе (если злой)
        isKamikaze: false, // Флаг камикадзе
        exhaustParticles: []
    };
}

// Получить случайный тип машины
function getRandomCarType() {
    const rand = Math.random();
    if (rand < 0.4) return CAR_TYPE.NORMAL;
    if (rand < 0.6) return CAR_TYPE.TAXI;
    if (rand < 0.7) return CAR_TYPE.SPORTS;
    if (rand < 0.85) return CAR_TYPE.TRUCK; // 15% грузовиков
    if (rand < 0.95) return CAR_TYPE.VAN;   // 10% фургонов
    return CAR_TYPE.MINI;                   // 5% мини
}

// Спавн машин
function spawnCars() {
    const now = Date.now();
    
    // Динамическое изменение сложности
    // Первые 20 секунд: очень медленно и мало машин
    // Далее: линейный рост скорости и плотности
    
    const timePlayedSeconds = (now - gameState.gameStartTime) / 1000;
    const timePlayedMinutes = timePlayedSeconds / 60;
    
    let speedFactor = 1.0;
    let spawnIntervalModifier = 0; // Сколько миллисекунд вычесть из интервала спавна

    if (timePlayedSeconds < 60) {
        // Старт: очень медленно (увеличили до 60 секунд)
        speedFactor = 0.6;
        spawnIntervalModifier = -800; // Добавляем 800мс к интервалу (реже спавн)
    } else {
        // Прогрессия: каждую минуту игра ускоряется медленнее
        // 1 мин = 1.1x, 2 мин = 1.2x, 3 мин = 1.3x и т.д. (было 0.3, стало 0.1)
        speedFactor = 0.9 + (timePlayedMinutes * 0.1);
        
        // Уменьшаем интервал спавна медленнее. Чем дольше играем, тем чаще машины.
        // Максимальное уменьшение - чтобы не спавнились в одной точке (было 400, стало 200)
        spawnIntervalModifier = Math.min(1000, timePlayedMinutes * 200); 
    }
    
    let baseSpawnRate = gameState.currentEvent === EVENTS.DOUBLE_TRAFFIC ? 1200 : 2500;
    let currentSpawnRate = Math.max(500, baseSpawnRate - spawnIntervalModifier); // Минимум 500мс
    
    if (gameState.currentEvent === EVENTS.ACCELERATION) {
        currentSpawnRate *= 0.7;
    }
    
    for (let dir = 0; dir < 4; dir++) {
        if (now - lastCarSpawn[dir] > currentSpawnRate) {
            // Проверка, можно ли спавнить
            if (canSpawnCar(dir)) {
                const car = createCar(dir);
                
                // Если машина не создана (все полосы заняты), пропускаем
                if (car === null) {
                    continue;
                }
                
                // Применяем модификатор скорости сразу при создании, 
                // но он будет пересчитываться и в updateCars для всех
                
                if (gameState.currentEvent === EVENTS.EMERGENCY && Math.random() < 0.3) {
                    car.isEmergency = true;
                    car.color = '#aa44aa';
                }
                if (gameState.currentEvent === EVENTS.GHOST_WAVES && Math.random() < 0.4) {
                    car.isGhost = true;
                }
                cars.push(car);
                lastCarSpawn[dir] = now;
            }
        }
    }
}

// Проверка возможности спавна
function canSpawnCar(direction) {
    // Определяем доступные полосы для этого направления
    let availableLanes = [];
    switch(direction) {
        case DIRECTION.TOP:
            availableLanes = [0, 1];
            break;
        case DIRECTION.BOTTOM:
            availableLanes = [2, 3];
            break;
        case DIRECTION.LEFT:
            availableLanes = [2, 3];
            break;
        case DIRECTION.RIGHT:
            availableLanes = [0, 1];
            break;
    }
    
    // Проверяем занятость полос по всей дороге
    const occupiedLanes = new Set();
    const roadCenterX = HOUSE_SIZE + ROAD_WIDTH / 2;
    const roadCenterY = HOUSE_SIZE + ROAD_WIDTH / 2;
    
    for (const car of cars) {
        if (car.direction !== direction) continue;
        
        // Проверяем, находится ли машина на дороге
        let isOnRoad = false;
        
        switch(direction) {
            case DIRECTION.TOP:
            case DIRECTION.BOTTOM:
                // Для вертикальных дорог проверяем X координату
                const roadLeft = HOUSE_SIZE;
                const roadRight = HOUSE_SIZE + ROAD_WIDTH;
                isOnRoad = car.x >= roadLeft && car.x <= roadRight && 
                           car.y >= -50 && car.y <= CANVAS_SIZE + 50;
                break;
            case DIRECTION.LEFT:
            case DIRECTION.RIGHT:
                // Для горизонтальных дорог проверяем Y координату
                const roadTop = HOUSE_SIZE;
                const roadBottom = HOUSE_SIZE + ROAD_WIDTH;
                isOnRoad = car.y >= roadTop && car.y <= roadBottom && 
                           car.x >= -50 && car.x <= CANVAS_SIZE + 50;
                break;
        }
        
        if (isOnRoad) {
            // Проверяем точное положение машины на полосе
            const expectedLaneOffset = (car.lane - 1.5) * LANE_WIDTH;
            let actualLaneOffset = 0;
            let isOnCorrectLane = false;
            
            switch(direction) {
                case DIRECTION.TOP:
                case DIRECTION.BOTTOM:
                    actualLaneOffset = car.x - roadCenterX;
                    isOnCorrectLane = Math.abs(actualLaneOffset - expectedLaneOffset) < LANE_WIDTH / 2;
                    break;
                case DIRECTION.LEFT:
                case DIRECTION.RIGHT:
                    actualLaneOffset = car.y - roadCenterY;
                    isOnCorrectLane = Math.abs(actualLaneOffset - expectedLaneOffset) < LANE_WIDTH / 2;
                    break;
            }
            
            // Если машина находится на своей полосе, считаем полосу занятой
            if (isOnCorrectLane) {
                occupiedLanes.add(car.lane);
            }
        }
    }
    
    // Если все полосы заняты, нельзя спавнить
    if (occupiedLanes.size >= availableLanes.length) {
        return false;
    }
    
    return true;
}

// Обновление машин
function updateCars() {
    // Динамическое ускорение машин со временем (замедлено)
    const timePlayedSeconds = (Date.now() - gameState.gameStartTime) / 1000;
    const timePlayedMinutes = timePlayedSeconds / 60;
    
    let globalSpeedMultiplier;
    if (timePlayedSeconds < 60) {
        // Первые 60 секунд - базовая скорость
        globalSpeedMultiplier = 0.8;
    } else {
        // После 60 секунд: +10% скорости каждую минуту (было 20%)
        globalSpeedMultiplier = 0.8 + (timePlayedMinutes - 1) * 0.1;
    }

    const eventSpeedMultiplier = gameState.currentEvent === EVENTS.SLOW_TRAFFIC ? 0.5 : 
                           gameState.currentEvent === EVENTS.ACCELERATION ? 1.8 : 1.0;
    
    const totalSpeedMultiplier = globalSpeedMultiplier * eventSpeedMultiplier;
    
    for (let i = cars.length - 1; i >= 0; i--) {
        const car = cars[i];
        
        // Обновление вихря
        if (gameState.currentEvent === EVENTS.WHIRL) {
            car.whirlOffset += car.whirlSpeed;
        }
        
        // Проверка светофора
        const light = trafficLights[car.direction];
        let canMove = false;
        
        if (gameState.currentEvent === EVENTS.INVERSION) {
            canMove = (light.state === TRAFFIC_LIGHT.RED) || car.isEmergency;
        } else {
            canMove = (light.state === TRAFFIC_LIGHT.GREEN) || 
                     (car.isEmergency) ||
                     (car.isGhost && gameState.currentEvent === EVENTS.GHOST_WAVES);
        }
        
        // Проверка, находится ли машина перед перекрёстком
        const approachingIntersection = isApproachingIntersection(car);
        const inIntersection = isInIntersection(car.x, car.y);
        
        // Проверка расстояния до впереди идущей машины (очередь)
        // Увеличиваем минимальную дистанцию для предотвращения столкновений
        const minDistance = Math.max(car.length, car.width) + 15; // Минимум длина машины + запас
        let canMoveForward = true;
        let frontCar = null;
        let minFrontDistance = Infinity;
        
        // Проверяем, нет ли машины впереди (в том же направлении и на той же полосе)
        for (const otherCar of cars) {
            if (otherCar === car || otherCar.direction !== car.direction) continue;
            // Более строгая проверка полосы - должны быть на одной полосе
            if (Math.abs(otherCar.lane - car.lane) > 0.1) continue; // Разные полосы
            
            let distance = 0;
            let isInFront = false;
            
            switch(car.direction) {
                case DIRECTION.TOP:
                    if (otherCar.y > car.y) {
                        distance = otherCar.y - car.y;
                        isInFront = true;
                    }
                    break;
                case DIRECTION.BOTTOM:
                    if (otherCar.y < car.y) {
                        distance = car.y - otherCar.y;
                        isInFront = true;
                    }
                    break;
                case DIRECTION.LEFT:
                    if (otherCar.x > car.x) {
                        distance = otherCar.x - car.x;
                        isInFront = true;
                    }
                    break;
                case DIRECTION.RIGHT:
                    if (otherCar.x < car.x) {
                        distance = car.x - otherCar.x;
                        isInFront = true;
                    }
                    break;
            }
            
            if (isInFront && distance < minFrontDistance) {
                minFrontDistance = distance;
                frontCar = otherCar;
            }
        }
        
        if (frontCar && minFrontDistance < minDistance) {
            canMoveForward = false;
        }
        
        if (!canMove && approachingIntersection && !inIntersection) {
            // Машина ждет на светофоре - останавливаемся!
            // Если красный (или зеленый при инверсии), мы должны остановиться перед стоп-линией.
            // Неважно, есть ли машина впереди, мы не можем проехать стоп-линию.
            
            canMoveForward = false;
            
            if (!canMoveForward) {
                car.isWaiting = true;
                car.waitTime += 16; // ~60 FPS
                
                // Обновление настроения при ожидании
                if (car.mood !== null) {
                    car.moodTime += 16;
                    
                    // Каждые 5 секунд (5000мс) увеличиваем уровень настроения
                    const moodIncreaseInterval = 5000;
                    const currentMoodLevel = Math.floor(car.moodTime / moodIncreaseInterval);
                    
                    if (currentMoodLevel > 0 && car.mood < MOOD_LEVEL.ANGRY) {
                        car.mood = Math.min(MOOD_LEVEL.ANGRY, car.mood + currentMoodLevel);
                        car.moodTime = 0; // Сбрасываем счетчик после увеличения
                    }
                    
                    // Если достигли 4 уровня (злой)
                    if (car.mood === MOOD_LEVEL.ANGRY) {
                        // Проверяем, есть ли машина впереди
                        if (!frontCar || minFrontDistance >= Infinity) {
                            // Первый в ряду - просто проезжаем сразу, не ждем
                            canMoveForward = true;
                            car.isWaiting = false;
                            car.waitTime = 0;
                            car.kamikazeTime = 0;
                        } else if (car.waitTime > 5000) {
                            // Есть машина впереди и ждем более 5 секунд - начинаем отсчет камикадзе
                            car.kamikazeTime += 16;
                            
                            // Через 5 секунд после достижения злости - камикадзе
                            if (car.kamikazeTime > 5000) {
                                // Камикадзе!
                                car.isKamikaze = true;
                                // Ускоряемся к машине впереди
                                const dx = frontCar.x - car.x;
                                const dy = frontCar.y - car.y;
                                const dist = Math.sqrt(dx*dx + dy*dy);
                                if (dist > 0) {
                                    car.x += (dx / dist) * (car.speed * totalSpeedMultiplier * 3); // Ускорение в 3 раза
                                    car.y += (dy / dist) * (car.speed * totalSpeedMultiplier * 3);
                                }
                            }
                        }
                    }
                }
                
                continue; // Машина должна остановиться перед перекрёстком
            }
        } else {
            car.isWaiting = false;
            car.waitTime = 0;
            car.kamikazeTime = 0;
            car.isKamikaze = false;
        }
        
        // Если машина уже в перекрёстке на красный - это нарушение, но пропускаем
        if (!canMove && inIntersection && !car.isEmergency && !car.isGhost) {
            // Продолжаем движение, но это рискованно
        }
        
        // Камикадзе атака - если злой водитель врезался
        if (car.isKamikaze && frontCar) {
            const dx = frontCar.x - car.x;
            const dy = frontCar.y - car.y;
            const dist = Math.sqrt(dx*dx + dy*dy);
            if (dist < (car.size + frontCar.size) / 2) {
                // Столкновение камикадзе!
                handleCollision(car, frontCar);
                cars.splice(i, 1);
                const frontIndex = cars.indexOf(frontCar);
                if (frontIndex !== -1) cars.splice(frontIndex, 1);
                continue;
            }
        }
        
        if (!canMoveForward) {
            continue; // Не можем двигаться, впереди машина
        }
        
        // Движение строго по направлению полосы (вертикально или горизонтально)
        const roadCenterX = HOUSE_SIZE + ROAD_WIDTH / 2;
        const roadCenterY = HOUSE_SIZE + ROAD_WIDTH / 2;
        const laneOffset = (car.lane - 1.5) * LANE_WIDTH;
        
        // Обновляем targetX и targetY, чтобы они всегда указывали на центр полосы
        let targetX, targetY;
        switch(car.direction) {
            case DIRECTION.TOP:
            case DIRECTION.BOTTOM:
                targetX = roadCenterX + laneOffset;
                targetY = car.targetY; // Сохраняем вертикальную цель
                car.targetX = targetX; // Обновляем X на центр полосы
                break;
            case DIRECTION.LEFT:
            case DIRECTION.RIGHT:
                targetX = car.targetX; // Сохраняем горизонтальную цель
                targetY = roadCenterY + laneOffset;
                car.targetY = targetY; // Обновляем Y на центр полосы
                break;
        }
        
        // Проверяем, достигла ли машина цели
        const dx = car.targetX - car.x;
        const dy = car.targetY - car.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        if (distance > 1) {
            const moveSpeed = car.speed * totalSpeedMultiplier;
            
            // Вихрь
            if (gameState.currentEvent === EVENTS.WHIRL && canMove) {
                const moveX = (dx / distance) * moveSpeed;
                const moveY = (dy / distance) * moveSpeed;
                const perpX = -dy / distance;
                const perpY = dx / distance;
                const whirlAmount = Math.sin(car.whirlOffset) * 3;
                car.x += moveX + perpX * whirlAmount;
                car.y += moveY + perpY * whirlAmount;
            } else {
                // Движение строго по направлению полосы (без отклонений)
                let moveX = 0;
                let moveY = 0;
                
                switch(car.direction) {
                    case DIRECTION.TOP:
                        // Движение вниз (y увеличивается)
                        moveY = moveSpeed;
                        break;
                    case DIRECTION.BOTTOM:
                        // Движение вверх (y уменьшается)
                        moveY = -moveSpeed;
                        break;
                    case DIRECTION.LEFT:
                        // Движение вправо (x увеличивается)
                        moveX = moveSpeed;
                        break;
                    case DIRECTION.RIGHT:
                        // Движение влево (x уменьшается)
                        moveX = -moveSpeed;
                        break;
                }
                
                // Применяем движение
                car.x += moveX;
                car.y += moveY;
                
                // Коррекция позиции - удерживаем машину строго по центру полосы
                // Применяем ПОСЛЕ движения с очень сильной коррекцией
                switch(car.direction) {
                    case DIRECTION.TOP:
                    case DIRECTION.BOTTOM:
                        // Вертикальное движение - корректируем X
                        const xDiff = targetX - car.x;
                        // Очень сильная коррекция для точного позиционирования по центру полосы
                        car.x += xDiff * 0.95;
                        break;
                    case DIRECTION.LEFT:
                    case DIRECTION.RIGHT:
                        // Горизонтальное движение - корректируем Y
                        const yDiff = targetY - car.y;
                        // Очень сильная коррекция для точного позиционирования по центру полосы
                        car.y += yDiff * 0.95;
                        break;
                }
            }
        } else {
            // Машина достигла цели - удаляем
            cars.splice(i, 1);
            continue;
        }
        
        // Обновление настроения (только если машина не ждет)
        if (!car.isWaiting && car.mood !== null) {
            // Настроение улучшается, когда машина движется
            if (car.mood > MOOD_LEVEL.HAPPY) {
                car.moodTime += 16;
                // Каждые 10 секунд настроение улучшается на 1 уровень
                if (car.moodTime > 10000) {
                    car.mood = Math.max(MOOD_LEVEL.HAPPY, car.mood - 1);
                    car.moodTime = 0;
                }
            }
        }
        
        // Создание частиц выхлопа
        if (Math.random() < 0.1) {
            const dx = car.targetX - car.x;
            const dy = car.targetY - car.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist > 0) {
                const backX = car.x - (dx / dist) * (car.size / 2 + 2);
                const backY = car.y - (dy / dist) * (car.size / 2 + 2);
                particles.push({
                    x: backX,
                    y: backY,
                    vx: (Math.random() - 0.5) * 0.5,
                    vy: (Math.random() - 0.5) * 0.5,
                    life: 0.5,
                    decay: 0.01,
                    color: '#3a3a3a',
                    size: Math.random() * 2 + 1
                });
            }
        }
        
        // Проверка коллизий
        for (let j = i + 1; j < cars.length; j++) {
            const otherCar = cars[j];
            if (checkCollision(car, otherCar)) {
                handleCollision(car, otherCar);
                cars.splice(i, 1);
                if (j < cars.length) cars.splice(j, 1);
                break;
            }
        }
    }
}

// Проверка, находится ли точка в перекрёстке
function isInIntersection(x, y) {
    const halfSize = INTERSECTION_SIZE / 2;
    const roadCenterX = HOUSE_SIZE + ROAD_WIDTH / 2;
    const roadCenterY = HOUSE_SIZE + ROAD_WIDTH / 2;
    return Math.abs(x - roadCenterX) < halfSize && Math.abs(y - roadCenterY) < halfSize;
}

// Проверка, приближается ли машина к перекрёстку
function isApproachingIntersection(car) {
    // Стоп-линии находятся на границах перекрестка
    const roadCenterX = HOUSE_SIZE + ROAD_WIDTH / 2;
    const roadCenterY = HOUSE_SIZE + ROAD_WIDTH / 2;
    const stopLineOffset = INTERSECTION_SIZE / 2;
    
    // Расстояние, на котором машина начинает тормозить (чуть больше размера машины + запас)
    const detectionZone = 40; 

    switch(car.direction) {
        case DIRECTION.TOP:
            // Едет вниз (y увеличивается). Стоп-линия: roadCenterY - stopLineOffset
            const stopY_Top = roadCenterY - stopLineOffset;
            const distTop = stopY_Top - car.y; // Положительное, если мы выше линии
            // Проверяем, что мы ПЕРЕД линией (dist > 0) и В ЗОНЕ детекции
            // Используем car.length для учета бампера
            return distTop < detectionZone && distTop > 0;

        case DIRECTION.BOTTOM:
            // Едет вверх (y уменьшается). Стоп-линия: roadCenterY + stopLineOffset
            const stopY_Bottom = roadCenterY + stopLineOffset;
            const distBottom = car.y - stopY_Bottom; // Положительное, если мы ниже линии
            return distBottom < detectionZone && distBottom > 0;

        case DIRECTION.LEFT:
            // Едет вправо (x увеличивается). Стоп-линия: roadCenterX - stopLineOffset
            const stopX_Left = roadCenterX - stopLineOffset;
            const distLeft = stopX_Left - car.x; // Положительное, если мы левее линии
            return distLeft < detectionZone && distLeft > 0;

        case DIRECTION.RIGHT:
            // Едет влево (x уменьшается). Стоп-линия: roadCenterX + stopLineOffset
            const stopX_Right = roadCenterX + stopLineOffset;
            const distRight = car.x - stopX_Right; // Положительное, если мы правее линии
            return distRight < detectionZone && distRight > 0;
    }
    return false;
}

// Проверка коллизии
function checkCollision(car1, car2) {
    if (car1.isGhost && car2.isGhost) return false;
    
    // ИСПРАВЛЕНИЕ: Машины в одном направлении и на одной полосе не сталкиваются
    // Они уже проверяют дистанцию и останавливаются друг за другом
    if (car1.direction === car2.direction && Math.abs(car1.lane - car2.lane) < 0.1) {
        return false; // Одна полоса, одна дорога - не сталкиваемся
    }
    
    // ИСПРАВЛЕНИЕ: Машины в противоположных направлениях не сталкиваются вне перекрестка
    // Противоположные направления: TOP-BOTTOM (0-2), LEFT-RIGHT (3-1)
    const isOpposite = (car1.direction === DIRECTION.TOP && car2.direction === DIRECTION.BOTTOM) ||
                       (car1.direction === DIRECTION.BOTTOM && car2.direction === DIRECTION.TOP) ||
                       (car1.direction === DIRECTION.LEFT && car2.direction === DIRECTION.RIGHT) ||
                       (car1.direction === DIRECTION.RIGHT && car2.direction === DIRECTION.LEFT);
    
    if (isOpposite) {
        // Проверяем, находятся ли обе машины в перекрестке
        const car1InIntersection = isInIntersection(car1.x, car1.y);
        const car2InIntersection = isInIntersection(car2.x, car2.y);
        
        // Если обе НЕ в перекрестке - они не могут столкнуться (разные стороны дороги)
        if (!car1InIntersection && !car2InIntersection) {
            return false;
        }
        // Если хотя бы одна в перекрестке - может быть столкновение (проверяем дальше)
    }
    
    // Более точная проверка коллизии с учетом реальных размеров машин
    const dx = car1.x - car2.x;
    const dy = car1.y - car2.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    
    // Используем максимальный размер (длину или ширину) для более точной проверки
    const car1MaxSize = Math.max(car1.length, car1.width);
    const car2MaxSize = Math.max(car2.length, car2.width);
    const collisionDistance = (car1MaxSize + car2MaxSize) / 2;
    
    return distance < collisionDistance;
}

// Создание частиц при столкновении
function createCollisionParticles(x, y) {
    for (let i = 0; i < 15; i++) {
        particles.push({
            x: x,
            y: y,
            vx: (Math.random() - 0.5) * 4,
            vy: (Math.random() - 0.5) * 4,
            life: 1.0,
            decay: 0.02,
            color: Math.random() > 0.5 ? '#ff4444' : '#ffaa44',
            size: Math.random() * 3 + 2
        });
    }
}

// Обработка коллизии
function handleCollision(car1, car2) {
    // Создаем частицы в месте столкновения
    const collisionX = (car1.x + car2.x) / 2;
    const collisionY = (car1.y + car2.y) / 2;
    createCollisionParticles(collisionX, collisionY);
    
    gameState.lives--;
    gameState.timeWithoutAccident = 0;
    gameState.multiplier = Math.max(1.0, gameState.multiplier - 0.2);
    
    updateHUD();
    
    if (gameState.lives <= 0) {
        endGame();
    }
}

// Обновление светофоров
function updateTrafficLights() {
    // Обновляем цвета кнопок в зависимости от состояния светофоров
    updateButtonColors();
}

// Обновление цветов кнопок
function updateButtonColors() {
    const roadCenterX = HOUSE_SIZE + ROAD_WIDTH / 2;
    const roadCenterY = HOUSE_SIZE + ROAD_WIDTH / 2;
    
    // W - TOP
    const hintTop = document.querySelector('.hint-top');
    if (hintTop) {
        const isGreen = trafficLights[DIRECTION.TOP].state === TRAFFIC_LIGHT.GREEN;
        hintTop.style.background = isGreen ? 'rgba(74, 122, 90, 0.4)' : 'rgba(122, 74, 74, 0.4)';
        hintTop.style.borderColor = isGreen ? 'rgba(100, 150, 120, 0.7)' : 'rgba(150, 100, 100, 0.7)';
        hintTop.style.color = isGreen ? 'rgba(120, 180, 140, 0.9)' : 'rgba(180, 120, 120, 0.9)';
    }
    
    // A - LEFT
    const hintLeft = document.querySelector('.hint-left');
    if (hintLeft) {
        const isGreen = trafficLights[DIRECTION.LEFT].state === TRAFFIC_LIGHT.GREEN;
        hintLeft.style.background = isGreen ? 'rgba(74, 122, 90, 0.4)' : 'rgba(122, 74, 74, 0.4)';
        hintLeft.style.borderColor = isGreen ? 'rgba(100, 150, 120, 0.7)' : 'rgba(150, 100, 100, 0.7)';
        hintLeft.style.color = isGreen ? 'rgba(120, 180, 140, 0.9)' : 'rgba(180, 120, 120, 0.9)';
    }
    
    // D - RIGHT
    const hintRight = document.querySelector('.hint-right');
    if (hintRight) {
        const isGreen = trafficLights[DIRECTION.RIGHT].state === TRAFFIC_LIGHT.GREEN;
        hintRight.style.background = isGreen ? 'rgba(74, 122, 90, 0.4)' : 'rgba(122, 74, 74, 0.4)';
        hintRight.style.borderColor = isGreen ? 'rgba(100, 150, 120, 0.7)' : 'rgba(150, 100, 100, 0.7)';
        hintRight.style.color = isGreen ? 'rgba(120, 180, 140, 0.9)' : 'rgba(180, 120, 120, 0.9)';
    }
    
    // S - BOTTOM
    const hintBottom = document.querySelector('.hint-bottom');
    if (hintBottom) {
        const isGreen = trafficLights[DIRECTION.BOTTOM].state === TRAFFIC_LIGHT.GREEN;
        hintBottom.style.background = isGreen ? 'rgba(74, 122, 90, 0.4)' : 'rgba(122, 74, 74, 0.4)';
        hintBottom.style.borderColor = isGreen ? 'rgba(100, 150, 120, 0.7)' : 'rgba(150, 100, 100, 0.7)';
        hintBottom.style.color = isGreen ? 'rgba(120, 180, 140, 0.9)' : 'rgba(180, 120, 120, 0.9)';
    }
}

// Система событий
function updateEvents() {
    const now = Date.now();
    
    // Завершение текущего события
    if (gameState.currentEvent !== EVENTS.NONE) {
        gameState.eventTime += 16;
        if (gameState.eventTime >= gameState.eventDuration) {
            // Сбрасываем параметры при окончании
            if (gameState.currentEvent === EVENTS.ACCELERATION) {
                 // Ничего не делаем, множитель пересчитается сам
            }
            
            gameState.currentEvent = EVENTS.NONE;
            gameState.eventTime = 0;
            document.getElementById('event-warning').classList.add('hidden');
            
            // Планируем следующее событие
            const nextDelay = 20000 + Math.random() * 20000; // 20-40 сек
            gameState.nextEventTime = Date.now() + nextDelay;
        }
    }
    
    // Спавн нового события (теперь по точному времени)
    if (gameState.currentEvent === EVENTS.NONE && now >= gameState.nextEventTime) {
        triggerRandomEvent();
    }
}

// Запуск случайного события
function triggerRandomEvent() {
    const eventList = Object.values(EVENTS).filter(e => e !== EVENTS.NONE);
    const event = eventList[Math.floor(Math.random() * eventList.length)];
    
    gameState.currentEvent = event;
    gameState.eventTime = 0;
    gameState.eventDuration = 10000 + Math.random() * 10000; // 10-20 секунд
    
    const eventNames = {
        [EVENTS.SLOW_TRAFFIC]: 'Медленное движение',
        [EVENTS.DARKNESS]: 'Темнота',
        [EVENTS.INVERSION]: 'Инверсия',
        [EVENTS.FOG]: 'Туман',
        [EVENTS.ACCELERATION]: 'Ускорение',
        [EVENTS.EMERGENCY]: 'Скорая помощь',
        [EVENTS.DOUBLE_TRAFFIC]: 'Двойной поток',
        [EVENTS.GHOST_WAVES]: 'Призрачные волны',
        [EVENTS.WHIRL]: 'Вихрь',
        [EVENTS.COLOR_BLINDNESS]: 'Дальтонизм'
    };
    
    const warningEl = document.getElementById('event-warning');
    warningEl.textContent = `⚠ ${eventNames[event]}`;
    warningEl.classList.remove('hidden');
}

// Обновление очков
function updateScore() {
    gameState.timeWithoutAccident += 16;
    
    // Множитель растёт со временем
    const timeBonus = Math.floor(gameState.timeWithoutAccident / 5000); // каждые 5 секунд
    gameState.multiplier = 1.0 + timeBonus * 0.1;
    
    // Очки за время
    gameState.score += Math.floor(0.1 * gameState.multiplier);
}

// Рендеринг
function render() {
    // Очистка - темный фон дорог (как на скрине)
    ctx.fillStyle = '#111111';
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    
    // Применяем камеру (зум и панорамирование)
    ctx.save();
    ctx.translate(CANVAS_SIZE / 2, CANVAS_SIZE / 2);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-CANVAS_SIZE / 2 + camera.x, -CANVAS_SIZE / 2 + camera.y);
    
    // Применение эффектов
    if (gameState.currentEvent === EVENTS.DARKNESS) {
        // Очень темный оверлей - машины еле видны
        ctx.fillStyle = 'rgba(0, 0, 0, 0.85)'; // Очень темный
        ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    }
    
    // Вместо filter: blur используем оверлей, чтобы не лагало
    if (gameState.currentEvent === EVENTS.FOG) {
        ctx.fillStyle = 'rgba(200, 200, 200, 0.5)'; // Густой белый туман
        ctx.fillRect(-CANVAS_SIZE, -CANVAS_SIZE, CANVAS_SIZE * 3, CANVAS_SIZE * 3);
    }
    
    // Рисование дорог (сначала, чтобы были под машинами)
    drawRoads();
    
    // Рисование домов (поверх фона, но под машинами если они заезжают)
    drawHouses();
    
    // Рисование перекрёстка
    drawIntersection();
    
    // Рисование светофоров
    drawTrafficLights();
    
    // Обновление и рисование частиц
    updateParticles();
    drawParticles();
    
    // Рисование машин
    drawCars();
    
    // Неоновые контуры в темноте
    if (gameState.currentEvent === EVENTS.DARKNESS) {
        drawNeonOutlines();
    }
    
    // Восстанавливаем трансформацию камеры
    ctx.restore();
}

// Рисование дорог
function drawRoads() {
    // Дороги - это просто отсутствие домов в данном стиле, так как фон уже черный (#111)
    // Но мы можем нарисовать разметку
    
    // Разметка (пунктирные линии)
    ctx.strokeStyle = '#333333'; // Тусклый серый
    ctx.lineWidth = 2;
    ctx.setLineDash([15, 15]); // Пунктир
    
    const roadCenterX = HOUSE_SIZE + ROAD_WIDTH / 2;
    const roadCenterY = HOUSE_SIZE + ROAD_WIDTH / 2;
    
    // Вертикальная центральная линия
    ctx.beginPath();
    ctx.moveTo(roadCenterX, 0);
    ctx.lineTo(roadCenterX, CANVAS_SIZE);
    ctx.stroke();
    
    // Горизонтальная центральная линия
    ctx.beginPath();
    ctx.moveTo(0, roadCenterY);
    ctx.lineTo(CANVAS_SIZE, roadCenterY);
    ctx.stroke();
    
    ctx.setLineDash([]); // Сброс пунктира
}

// Рисование перекрёстка
function drawIntersection() {
    const roadCenterX = HOUSE_SIZE + ROAD_WIDTH / 2;
    const roadCenterY = HOUSE_SIZE + ROAD_WIDTH / 2;
    
    // Перекрёсток - это просто пересечение дорог, не отдельный квадрат
    // Пешеходные переходы (яркие белые полосы)
    ctx.fillStyle = '#ffffff';
    const crossSize = 8;
    
    // Верхний
    for (let x = roadCenterX - INTERSECTION_SIZE / 2; x < roadCenterX + INTERSECTION_SIZE / 2; x += crossSize * 2) {
        ctx.fillRect(x, roadCenterY - INTERSECTION_SIZE / 2, crossSize, 4);
    }
    
    // Нижний
    for (let x = roadCenterX - INTERSECTION_SIZE / 2; x < roadCenterX + INTERSECTION_SIZE / 2; x += crossSize * 2) {
        ctx.fillRect(x, roadCenterY + INTERSECTION_SIZE / 2 - 4, crossSize, 4);
    }
    
    // Левый
    for (let y = roadCenterY - INTERSECTION_SIZE / 2; y < roadCenterY + INTERSECTION_SIZE / 2; y += crossSize * 2) {
        ctx.fillRect(roadCenterX - INTERSECTION_SIZE / 2, y, 4, crossSize);
    }
    
    // Правый
    for (let y = roadCenterY - INTERSECTION_SIZE / 2; y < roadCenterY + INTERSECTION_SIZE / 2; y += crossSize * 2) {
        ctx.fillRect(roadCenterX + INTERSECTION_SIZE / 2 - 4, y, 4, crossSize);
    }
}

// Рисование домов
function drawHouses() {
    const houseColor = '#222222'; // Темно-серый (блоки)
    const windowLitColor = '#d97706'; // Оранжевый/Золотой (свет)
    const windowDarkColor = '#1f1f1f'; // Почти черный (выключенный свет)
    const gridSize = 8; // Сетка окон
    
    // Рисуем 4 блока
    drawHouse(0, 0, HOUSE_SIZE, houseColor, windowLitColor, windowDarkColor, gridSize);
    drawHouse(CANVAS_SIZE - HOUSE_SIZE, 0, HOUSE_SIZE, houseColor, windowLitColor, windowDarkColor, gridSize);
    drawHouse(0, CANVAS_SIZE - HOUSE_SIZE, HOUSE_SIZE, houseColor, windowLitColor, windowDarkColor, gridSize);
    drawHouse(CANVAS_SIZE - HOUSE_SIZE, CANVAS_SIZE - HOUSE_SIZE, HOUSE_SIZE, houseColor, windowLitColor, windowDarkColor, gridSize);
}

// Рисование дома с деталями
function drawHouse(houseX, houseY, houseSize, houseColor, windowLitColor, windowDarkColor, gridSize) {
    // Основной корпус
    ctx.fillStyle = houseColor;
    ctx.fillRect(houseX, houseY, houseSize, houseSize);
    
    // Отступы для окон
    const padding = 10;
    const windowSize = (houseSize - padding * 2) / gridSize - 4; // Размер окна
    const spacing = 4; // Расстояние между окнами
    
    // Хеш для мерцания окон
    const timeHash = Math.floor(Date.now() / 2000); // Меняется каждые 2 секунды
    
    for (let i = 0; i < gridSize; i++) {
        for (let j = 0; j < gridSize; j++) {
            const x = houseX + padding + i * (windowSize + spacing);
            const y = houseY + padding + j * (windowSize + spacing);
            
            // Паттерн с учетом времени (рандомное свечение)
            const seed = (houseX + houseY + i * 13 + j * 17 + timeHash * 7);
            // Простой генератор псевдослучайных чисел
            const randomVal = Math.sin(seed) * 10000 - Math.floor(Math.sin(seed) * 10000);
            
            const isLit = randomVal > 0.6; // 40% окон светятся
            
            if (isLit) {
                ctx.fillStyle = windowLitColor;
            } else {
                ctx.fillStyle = windowDarkColor;
            }
            
            ctx.fillRect(x, y, windowSize, windowSize);
        }
    }
}

// Рисование светофоров
function drawTrafficLights() {
    const roadCenterX = HOUSE_SIZE + ROAD_WIDTH / 2;
    const roadCenterY = HOUSE_SIZE + ROAD_WIDTH / 2;
    
    // Позиции светофоров (у стоп-линий)
    const positions = {
        [DIRECTION.TOP]: { x: roadCenterX - 40, y: roadCenterY - INTERSECTION_SIZE / 2 - 5 },
        [DIRECTION.RIGHT]: { x: roadCenterX + INTERSECTION_SIZE / 2 + 5, y: roadCenterY - 40 },
        [DIRECTION.BOTTOM]: { x: roadCenterX + 40, y: roadCenterY + INTERSECTION_SIZE / 2 + 5 },
        [DIRECTION.LEFT]: { x: roadCenterX - INTERSECTION_SIZE / 2 - 5, y: roadCenterY + 40 }
    };

    for (let dir = 0; dir < 4; dir++) {
        const light = trafficLights[dir];
        const pos = positions[dir];
        
        ctx.save();
        
        // Упрощенный дальтонизм - просто делаем все светофоры одного цвета (желтый)
        let color;
        if (gameState.currentEvent === EVENTS.COLOR_BLINDNESS) {
            // Все светофоры желтые при дальтонизме
            color = '#eab308';
        } else {
            // Обычные цвета
            color = light.state === TRAFFIC_LIGHT.GREEN ? '#22c55e' : '#ef4444';
        }
        
        ctx.fillStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = 10;
        
        if (dir === DIRECTION.TOP || dir === DIRECTION.BOTTOM) {
            // Горизонтальная полоска для вертикальных дорог
            ctx.fillRect(pos.x - 10, pos.y - 2, 20, 4);
        } else {
            // Вертикальная полоска для горизонтальных дорог
            ctx.fillRect(pos.x - 2, pos.y - 10, 4, 20);
        }
        
        ctx.shadowBlur = 0;
        ctx.restore();
    }
}

// Обновление частиц
function updateParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life -= p.decay;
        p.vx *= 0.98;
        p.vy *= 0.98;
        
        if (p.life <= 0) {
            particles.splice(i, 1);
        }
    }
}

// Рисование частиц
function drawParticles() {
    for (const p of particles) {
        ctx.save();
        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

// Рисование машин
function drawCars() {
    for (const car of cars) {
        ctx.save();
        
        if (car.isGhost) {
            ctx.globalAlpha = 0.4;
        }
        
        // Определение угла поворота
        const dx = car.targetX - car.x;
        const dy = car.targetY - car.y;
        const angle = Math.atan2(dy, dx);
        
        ctx.translate(car.x, car.y);
        ctx.rotate(angle);
        
        // Размеры из свойств машины
        const w = car.length; // Длина вдоль движения
        const h = car.width;  // Ширина поперек
        
        // Мигание красным перед камикадзе (за 4 секунды до атаки)
        let shouldFlash = false;
        if (car.mood === MOOD_LEVEL.ANGRY && car.kamikazeTime > 1000 && car.kamikazeTime < 5000) {
            const flashRate = Math.sin(Date.now() / 100) > 0; // Быстрое мигание
            shouldFlash = flashRate;
        }
        
        // Корпус
        ctx.fillStyle = shouldFlash ? '#ff0000' : car.color;
        ctx.shadowColor = shouldFlash ? '#ff0000' : 'black';
        ctx.shadowBlur = shouldFlash ? 15 : 5;
        // Рисуем прямоугольник, центрированный по оси
        ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.shadowBlur = 0;
        
        // Детализация
        if (car.type === CAR_TYPE.SPORTS) {
            // Спортивная полоса
            ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
            ctx.fillRect(-w / 2, -2, w, 4);
        } else if (car.type === CAR_TYPE.TAXI) {
             // Шашечки
             ctx.fillStyle = 'black';
             const checkSize = 4;
             // Рисуем ряд шашечек
             for (let cx = -w/2 + 4; cx < w/2 - 4; cx += checkSize * 2) {
                 ctx.fillRect(cx, -h/4, checkSize, checkSize);
             }
        } else if (car.type === CAR_TYPE.TRUCK) {
            // Кабина грузовика (чуть темнее спереди)
            ctx.fillStyle = 'rgba(0,0,0,0.2)';
            ctx.fillRect(w/2 - 8, -h/2, 8, h);
        } else if (car.type === CAR_TYPE.VAN) {
            // Полосы на крыше фургона
            ctx.fillStyle = 'rgba(0,0,0,0.1)';
            ctx.fillRect(-w/2 + 2, -h/2 + 2, w-4, h-4);
        } else if (car.type === CAR_TYPE.NORMAL || car.type === CAR_TYPE.MINI) {
            // Окна
            ctx.fillStyle = '#222';
            // Лобовое
            ctx.fillRect(w/4, -h/2 + 2, 4, h - 4);
            // Заднее
            ctx.fillRect(-w/4 - 2, -h/2 + 2, 3, h - 4);
        }

        // Фары (передние - желтые)
        ctx.fillStyle = '#facc15';
        ctx.fillRect(w / 2 - 1, -h / 2 + 1, 1, 4);
        ctx.fillRect(w / 2 - 1, h / 2 - 5, 1, 4);

        // Фары (задние - красные)
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-w / 2, -h / 2 + 1, 1, 4);
        ctx.fillRect(-w / 2, h / 2 - 5, 1, 4);
        
        ctx.restore();
        
        // Рисование диалогового окошка с настроением
        if (car.mood !== null) {
            drawMoodBubble(car);
        }
    }
}

// Рисование диалогового окошка с настроением
function drawMoodBubble(car) {
    ctx.save();
    
    // Позиция окошка над машиной
    const bubbleX = car.x;
    const bubbleY = car.y - car.length / 2 - 25;
    
    // Размеры окошка (пиксельный стиль - четкие размеры)
    const bubbleWidth = 60;
    const bubbleHeight = 30;
    const pixelSize = 2; // Размер пикселя для пиксельного стиля
    
    // Пиксельный белый фон окошка
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    
    // Рисуем пиксельный прямоугольник (без скругления)
    const rectX = Math.floor(bubbleX - bubbleWidth/2);
    const rectY = Math.floor(bubbleY - bubbleHeight);
    ctx.fillRect(rectX, rectY, bubbleWidth, bubbleHeight);
    ctx.strokeRect(rectX, rectY, bubbleWidth, bubbleHeight);
    
    // Пиксельная рамка внутри (для эффекта пиксельности)
    ctx.strokeStyle = '#cccccc';
    ctx.lineWidth = 1;
    ctx.strokeRect(rectX + 2, rectY + 2, bubbleWidth - 4, bubbleHeight - 4);
    
    // Хвостик окошка (пиксельный треугольник)
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(Math.floor(bubbleX - 8), Math.floor(bubbleY));
    ctx.lineTo(Math.floor(bubbleX), Math.floor(bubbleY + 8));
    ctx.lineTo(Math.floor(bubbleX + 8), Math.floor(bubbleY));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    
    // Эмодзи настроения
    if (MOOD_EMOJIS[car.mood]) {
        ctx.font = '20px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#000000'; // Черный текст на белом фоне
        ctx.fillText(MOOD_EMOJIS[car.mood], bubbleX, bubbleY - bubbleHeight/2);
    }
    
    // Текст уровня (только для злого)
    if (car.mood === MOOD_LEVEL.ANGRY && car.kamikazeTime > 1000) {
        const timeLeft = Math.ceil((5000 - car.kamikazeTime) / 1000);
        ctx.font = '10px Arial';
        ctx.fillStyle = '#ff0000';
        ctx.fillText(`${timeLeft}с`, bubbleX, bubbleY - bubbleHeight/2 + 12);
    }
    
    ctx.restore();
}

// Функция для затемнения цвета
function darkenColor(color, amount) {
    const num = parseInt(color.replace("#", ""), 16);
    const r = Math.max(0, Math.min(255, (num >> 16) - amount * 255));
    const g = Math.max(0, Math.min(255, ((num >> 8) & 0x00FF) - amount * 255));
    const b = Math.max(0, Math.min(255, (num & 0x0000FF) - amount * 255));
    return `rgb(${Math.floor(r)}, ${Math.floor(g)}, ${Math.floor(b)})`;
}

// Рисование неоновых контуров (для темноты)
function drawNeonOutlines() {
    ctx.strokeStyle = '#4a6a7a'; // Тусклый неоновый цвет
    ctx.lineWidth = 2;
    ctx.shadowBlur = 12;
    ctx.shadowColor = '#4a6a7a';
    
    // Контуры дорог
    ctx.strokeRect(HOUSE_SIZE, 0, ROAD_WIDTH, CANVAS_SIZE);
    ctx.strokeRect(0, HOUSE_SIZE, CANVAS_SIZE, ROAD_WIDTH);
    
    // Контуры машин (мягкое свечение)
    for (const car of cars) {
        ctx.strokeStyle = car.color;
        ctx.shadowColor = car.color;
        ctx.shadowBlur = 8;
        ctx.strokeRect(car.x - car.size / 2, car.y - car.size / 2, car.size, car.size);
    }
    
    ctx.shadowBlur = 0;
}

// Обновление HUD
function updateHUD() {
    document.getElementById('lives').textContent = gameState.lives;
    document.getElementById('score').textContent = Math.floor(gameState.score);
    document.getElementById('multiplier').textContent = `x${gameState.multiplier.toFixed(1)}`;
    
    // Обновление таймера ивента
    const timerEl = document.getElementById('nextEventTimer');
    if (gameState.currentEvent === EVENTS.NONE) {
        const timeLeft = Math.max(0, Math.ceil((gameState.nextEventTime - Date.now()) / 1000));
        timerEl.textContent = `След. событие: ${timeLeft}с`;
    } else {
        const eventLeft = Math.max(0, Math.ceil((gameState.eventDuration - gameState.eventTime) / 1000));
        timerEl.textContent = `Событие: ${eventLeft}с`;
    }
}

// Игровой цикл
function gameLoop() {
    if (!gameState.running) return;
    
    updateTrafficLights();
    spawnCars();
    updateCars();
    updateEvents();
    updateScore();
    render();
    updateHUD();
    
    requestAnimationFrame(gameLoop);
}

// Начало игры (глобальная функция)
window.startGame = function() {
    document.getElementById('startScreen').classList.add('hidden');
    gameState.running = true;
    gameState.lives = 5; // Сделали 5 жизней
    gameState.score = 0;
    gameState.multiplier = 1.0;
    gameState.timeWithoutAccident = 0;
    gameState.currentEvent = EVENTS.NONE;
    gameState.gameStartTime = Date.now(); // Время старта для увеличения сложности
    gameState.lastEventTime = Date.now();
    gameState.nextEventTime = Date.now() + 30000; // Первое событие через 30 сек
    
    cars = [];
    
    // Сброс светофоров
    for (let dir = 0; dir < 4; dir++) {
        trafficLights[dir] = { state: TRAFFIC_LIGHT.RED, yellowTime: 0 };
    }
    trafficLights[DIRECTION.TOP].state = TRAFFIC_LIGHT.GREEN;
    
    updateHUD();
    gameLoop();
};

// Конец игры
function endGame() {
    gameState.running = false;
    document.getElementById('finalScore').textContent = Math.floor(gameState.score);
    document.getElementById('gameOver').classList.remove('hidden');
}

// Инициализация при загрузке
init();
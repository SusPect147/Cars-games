// Основной игровой модуль - объединяет все части игры
// Импорты всех модулей
import {
    CANVAS_SIZE, INTERSECTION_SIZE, ROAD_WIDTH, HOUSE_SIZE,
    DIRECTION, TRAFFIC_LIGHT, CAR_TYPE, EVENTS, MOOD_LEVEL, MOOD_EMOJIS, GAME_CONSTANTS
} from './config.js';

import { createCar, canSpawnCar } from './cars.js';
import { updateEvents, getEventSpeedMultiplier, getEventSpawnRate } from './events.js';
import { 
    updateSpatialGrid, 
    isInIntersection, 
    isApproachingIntersection, 
    checkCollision, 
    findPotentialCollisions 
} from './collision.js';
import { 
    createExhaustParticle, 
    createCollisionParticles, 
    updateParticles, 
    drawParticles,
    clearParticles 
} from './particles.js';
import { isValidNumber, safeNormalize, safeDistance, getLaneSide, getLaneCenterOffset } from './utils.js';

// Canvas и контекст
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
canvas.width = CANVAS_SIZE;
canvas.height = CANVAS_SIZE;
// Передаем фактический размер в CSS, чтобы все оверлеи совпадали с полем
document.documentElement.style.setProperty('--game-size', `${CANVAS_SIZE}px`);

// Игровое состояние
let gameState = {
    running: false,
    lives: GAME_CONSTANTS.INITIAL_LIVES,
    score: GAME_CONSTANTS.INITIAL_SCORE,
    multiplier: GAME_CONSTANTS.INITIAL_MULTIPLIER,
    timeWithoutAccident: 0,
    currentEvent: EVENTS.NONE,
    eventTime: 0,
    eventDuration: 0,
    lastEventTime: 0,
    gameStartTime: 0,
    nextEventTime: 0,
    adminControls: {
        speedMultiplier: 1,
        spawnMultiplier: 1,
        forcedEvent: EVENTS.NONE
    }
};

// Светофоры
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

// Камера
let camera = {
    x: 0,
    y: 0,
    zoom: 1.0,
    minZoom: 0.5,
    maxZoom: 2.0
};

let isDragging = false;
let dragStart = { x: 0, y: 0 };

const roadCenterX = HOUSE_SIZE + ROAD_WIDTH / 2;
const roadCenterY = HOUSE_SIZE + ROAD_WIDTH / 2;

const EVENT_DISPLAY_NAMES = {
    [EVENTS.NONE]: 'Нет',
    [EVENTS.ACCELERATION]: 'Ускорение',
    [EVENTS.SLOW_TRAFFIC]: 'Медленное движение',
    [EVENTS.DARKNESS]: 'Темнота',
    [EVENTS.FOG]: 'Туман',
    [EVENTS.INVERSION]: 'Инверсия',
    [EVENTS.DOUBLE_TRAFFIC]: 'Двойной поток',
    [EVENTS.GHOST_WAVES]: 'Призрачные волны',
    [EVENTS.EMERGENCY]: 'Аварийные службы',
    [EVENTS.WHIRL]: 'Вихрь',
    [EVENTS.COLOR_BLINDNESS]: 'Дальтонизм'
};

// Обработка колесика мыши для зума
function handleWheel(e) {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.1 : 0.1;
    camera.zoom = Math.max(camera.minZoom, Math.min(camera.maxZoom, camera.zoom + delta));
}

// Проверка клика по светофору
function checkTrafficLightClick(x, y) {
    const hitRadius = GAME_CONSTANTS.TRAFFIC_LIGHT_HIT_RADIUS;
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

// Обработка панорамирования и кликов
function handleMouseDown(e) {
    const rect = canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;
    
    const worldX = ((clickX - CANVAS_SIZE/2 - camera.x) / camera.zoom) + CANVAS_SIZE/2;
    const worldY = ((clickY - CANVAS_SIZE/2 - camera.y) / camera.zoom) + CANVAS_SIZE/2;
    
    if (checkTrafficLightClick(worldX, worldY)) {
        return;
    }

    isDragging = true;
    dragStart.x = clickX;
    dragStart.y = clickY;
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

// Переключение светофора
function toggleTrafficLight(direction) {
    if (direction < 0 || direction > 3) return;
    
    const light = trafficLights[direction];
    if (!light) return;
    
    if (light.state === TRAFFIC_LIGHT.RED) {
        light.state = TRAFFIC_LIGHT.GREEN;
    } else if (light.state === TRAFFIC_LIGHT.GREEN) {
        light.state = TRAFFIC_LIGHT.RED;
    }
    
    updateButtonColors();
}

// Обновление цветов кнопок
function updateButtonColors() {
    const hintTop = document.querySelector('.hint-top');
    const hintLeft = document.querySelector('.hint-left');
    const hintRight = document.querySelector('.hint-right');
    const hintBottom = document.querySelector('.hint-bottom');
    
    const hints = [
        { el: hintTop, dir: DIRECTION.TOP },
        { el: hintLeft, dir: DIRECTION.LEFT },
        { el: hintRight, dir: DIRECTION.RIGHT },
        { el: hintBottom, dir: DIRECTION.BOTTOM }
    ];
    
    for (const { el, dir } of hints) {
        if (!el) continue;
        const isGreen = trafficLights[dir].state === TRAFFIC_LIGHT.GREEN;
        el.style.background = isGreen ? 'rgba(74, 122, 90, 0.4)' : 'rgba(122, 74, 74, 0.4)';
        el.style.borderColor = isGreen ? 'rgba(100, 150, 120, 0.7)' : 'rgba(150, 100, 100, 0.7)';
        el.style.color = isGreen ? 'rgba(120, 180, 140, 0.9)' : 'rgba(180, 120, 120, 0.9)';
    }
}

// Спавн машин
function spawnCars() {
    const now = Date.now();
    const timePlayedSeconds = (now - gameState.gameStartTime) / 1000;
    const timePlayedMinutes = timePlayedSeconds / 60;
    
    let spawnIntervalModifier = 0;
    
    if (timePlayedSeconds < GAME_CONSTANTS.EASY_PHASE_DURATION) {
        spawnIntervalModifier = -800;
    } else {
        spawnIntervalModifier = Math.min(
            GAME_CONSTANTS.SPAWN_INTERVAL_MODIFIER_MAX, 
            timePlayedMinutes * GAME_CONSTANTS.SPAWN_INTERVAL_MODIFIER_PER_MINUTE
        );
    }
    
    let baseSpawnRate = getEventSpawnRate(gameState.currentEvent, GAME_CONSTANTS.SPAWN_INTERVAL_BASE);
    let currentSpawnRate = Math.max(GAME_CONSTANTS.SPAWN_INTERVAL_MIN, baseSpawnRate - spawnIntervalModifier);
    currentSpawnRate = currentSpawnRate / gameState.adminControls.spawnMultiplier;
    
    for (let dir = 0; dir < 4; dir++) {
        if (now - lastCarSpawn[dir] > currentSpawnRate) {
            if (canSpawnCar(dir, cars)) {
                const car = createCar(dir, cars);
                
                if (car === null) continue;
                
                if (gameState.currentEvent === EVENTS.EMERGENCY && Math.random() < GAME_CONSTANTS.EMERGENCY_SPAWN_CHANCE) {
                    car.isEmergency = true;
                    car.color = '#aa44aa';
                }
                // Во время призрачных волн большинство машин становятся призраками
                if (gameState.currentEvent === EVENTS.GHOST_WAVES && Math.random() < GAME_CONSTANTS.GHOST_SPAWN_CHANCE) {
                    car.isGhost = true;
                }
                cars.push(car);
                lastCarSpawn[dir] = now;
            }
        }
    }
}

// Обновление машин (упрощенная версия с исправлением бага камикадзе)
function updateCars() {
    const timePlayedSeconds = (Date.now() - gameState.gameStartTime) / 1000;
    const timePlayedMinutes = timePlayedSeconds / 60;
    
    let globalSpeedMultiplier;
    if (timePlayedSeconds < GAME_CONSTANTS.EASY_PHASE_DURATION) {
        globalSpeedMultiplier = GAME_CONSTANTS.INITIAL_GLOBAL_SPEED;
    } else {
        globalSpeedMultiplier = GAME_CONSTANTS.INITIAL_GLOBAL_SPEED + (timePlayedMinutes - 1) * GAME_CONSTANTS.SPEED_GROWTH_PER_MINUTE;
    }

    const eventSpeedMultiplier = getEventSpeedMultiplier(gameState.currentEvent);
    const totalSpeedMultiplier = globalSpeedMultiplier * eventSpeedMultiplier * gameState.adminControls.speedMultiplier;
    
    // Обновляем spatial grid для оптимизации коллизий
    updateSpatialGrid(cars);
    
    const carsToRemove = [];
    
    for (let i = cars.length - 1; i >= 0; i--) {
        const car = cars[i];
        if (!isValidNumber(car.x) || !isValidNumber(car.y)) {
            carsToRemove.push(i);
            continue;
        }
        
        
        // Проверка светофора
        // Призраки полностью игнорируют светофоры и правила движения
        const light = trafficLights[car.direction];
        let canMove = false;
        
        if (car.isGhost && gameState.currentEvent === EVENTS.GHOST_WAVES) {
            canMove = true; // Призраки всегда могут двигаться
        } else if (gameState.currentEvent === EVENTS.INVERSION) {
            canMove = (light.state === TRAFFIC_LIGHT.RED) || car.isEmergency;
        } else {
            canMove = (light.state === TRAFFIC_LIGHT.GREEN) || car.isEmergency;
        }
        
        const approachingIntersection = isApproachingIntersection(car, INTERSECTION_SIZE, roadCenterX, roadCenterY);
        const inIntersection = isInIntersection(car.x, car.y, INTERSECTION_SIZE, roadCenterX, roadCenterY);
        
        // ВАЖНО: Вычисляем targetX и targetY ДО их использования в коррекции позиции
        // Центр полосы: середина половины дороги (от разметки до края)
        const laneOffset = getLaneCenterOffset(car.lane);
        
        let targetX, targetY;
        
        // ВАЖНО: Обновляем targetX и targetY для точного позиционирования
        switch(car.direction) {
            case DIRECTION.TOP:
            case DIRECTION.BOTTOM:
                // Для вертикальных дорог обновляем targetX на центр полосы
                targetX = roadCenterX + laneOffset;
                targetY = car.targetY;  // Сохраняем вертикальную цель
                car.targetX = targetX;  // ОБЯЗАТЕЛЬНО обновляем targetX
                break;
            case DIRECTION.LEFT:
            case DIRECTION.RIGHT:
                // Для горизонтальных дорог обновляем targetY на центр полосы
                targetX = car.targetX;  // Сохраняем горизонтальную цель
                targetY = roadCenterY + laneOffset;
                car.targetY = targetY;  // ОБЯЗАТЕЛЬНО обновляем targetY
                break;
        }
        
        // КРИТИЧЕСКИ ВАЖНО: Применяем коррекцию позиции ВСЕГДА, даже когда машина стоит
        // Это гарантирует, что машина всегда строго по центру полосы
        // УСИЛЕННАЯ коррекция для предотвращения отклонений
        switch(car.direction) {
            case DIRECTION.TOP:
            case DIRECTION.BOTTOM:
                const xDiff = targetX - car.x;
                // Мгновенная коррекция для точного центрирования
                if (Math.abs(xDiff) > 0.1) {
                    car.x += xDiff * 0.999;  // Еще более сильная коррекция (0.999)
                } else if (Math.abs(xDiff) > 0.01) {
                    car.x = targetX;  // Точное позиционирование при малых отклонениях
                }
                break;
            case DIRECTION.LEFT:
            case DIRECTION.RIGHT:
                const yDiff = targetY - car.y;
                // Мгновенная коррекция для точного центрирования
                if (Math.abs(yDiff) > 0.1) {
                    car.y += yDiff * 0.999;  // Еще более сильная коррекция (0.999)
                } else if (Math.abs(yDiff) > 0.01) {
                    car.y = targetY;  // Точное позиционирование при малых отклонениях
                }
                break;
        }
        
        // УВЕЛИЧЕННОЕ минимальное расстояние для предотвращения столкновений
        // Используем максимальный размер машины + большой запас
        const maxCarDimension = Math.max(car.length, car.width);
        const minDistance = maxCarDimension + GAME_CONSTANTS.MIN_CAR_DISTANCE_OFFSET + 15;  // Увеличенный запас 15px
        let canMoveForward = true;
        let frontCar = null;
        let minFrontDistance = Infinity;
        let frontCarIndex = -1;
        
        // Призраки не проверяют машины впереди - проходят сквозь них
        const isGhost = car.isGhost && gameState.currentEvent === EVENTS.GHOST_WAVES;
        
        // Проверяем машины впереди - более строгая проверка (только для не-призраков)
        if (!isGhost) {
            for (let j = 0; j < cars.length; j++) {
                const otherCar = cars[j];
                if (otherCar === car || otherCar.direction !== car.direction) continue;
                
                // Проверяем, что машины на одной полосе
                if (getLaneSide(otherCar.lane) !== getLaneSide(car.lane)) continue;
                
                // Дополнительная проверка: машины должны быть близко по перпендикулярной оси
                let perpDistance = 0;
                switch(car.direction) {
                    case DIRECTION.TOP:
                    case DIRECTION.BOTTOM:
                        perpDistance = Math.abs(otherCar.x - car.x);
                        break;
                    case DIRECTION.LEFT:
                    case DIRECTION.RIGHT:
                        perpDistance = Math.abs(otherCar.y - car.y);
                        break;
                }
                
                // Если машины слишком далеко по перпендикулярной оси, пропускаем
                // УВЕЛИЧЕНО для большей безопасности
                if (perpDistance > 12) continue;  // Максимальное отклонение 12px (более строго)
                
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
                    frontCarIndex = j;
                }
            }
        }
        
        // СТРОГАЯ проверка: если машина впереди слишком близко, останавливаемся
        // Используем увеличенное минимальное расстояние для безопасности
        // Призраки не останавливаются из-за машин впереди
        if (!isGhost && frontCar && minFrontDistance < minDistance) {
            canMoveForward = false;
            
            // Дополнительная проверка: если машины очень близко, принудительно останавливаемся
            // и применяем коррекцию позиции для предотвращения столкновения
            if (minFrontDistance < maxCarDimension + 10) {
                // КРИТИЧЕСКАЯ СИТУАЦИЯ: машины слишком близко, применяем экстренную коррекцию
                switch(car.direction) {
                    case DIRECTION.TOP:
                    case DIRECTION.BOTTOM:
                        const xDiffEmergency = targetX - car.x;
                        if (Math.abs(xDiffEmergency) > 0.01) {
                            car.x = targetX;  // Мгновенная коррекция
                        }
                        // Дополнительная коррекция: отодвигаем машину назад, если она слишком близко
                        if (minFrontDistance < maxCarDimension) {
                            const backOffset = (maxCarDimension - minFrontDistance) * 0.5;
                            switch(car.direction) {
                                case DIRECTION.TOP:
                                    car.y = Math.max(car.y, frontCar.y - minDistance);
                                    break;
                                case DIRECTION.BOTTOM:
                                    car.y = Math.min(car.y, frontCar.y + minDistance);
                                    break;
                            }
                        }
                        break;
                    case DIRECTION.LEFT:
                    case DIRECTION.RIGHT:
                        const yDiffEmergency = targetY - car.y;
                        if (Math.abs(yDiffEmergency) > 0.01) {
                            car.y = targetY;  // Мгновенная коррекция
                        }
                        // Дополнительная коррекция: отодвигаем машину назад, если она слишком близко
                        if (minFrontDistance < maxCarDimension) {
                            switch(car.direction) {
                                case DIRECTION.LEFT:
                                    car.x = Math.max(car.x, frontCar.x - minDistance);
                                    break;
                                case DIRECTION.RIGHT:
                                    car.x = Math.min(car.x, frontCar.x + minDistance);
                                    break;
                            }
                        }
                        break;
                }
            }
        }
        
        // Время в состоянии злости и нарушение правил
        if (car.mood === MOOD_LEVEL.ANGRY) {
            car.angryDuration += GAME_CONSTANTS.FRAME_TIME;
        } else {
            car.angryDuration = 0;
            car.isRuleBreaker = false;
        }
        
        // Спустя 5 секунд злости начинаем нарушать светофор
        if (car.angryDuration >= 5000) {
            car.isRuleBreaker = true;
        }
        
        // Злой и первый в полосе: игнорируем светофор
        if ((car.mood === MOOD_LEVEL.ANGRY && !frontCar) || car.isRuleBreaker) {
            canMove = true;
        }
        
        // Призраки полностью игнорируют все правила - всегда могут двигаться
        if (car.isGhost && gameState.currentEvent === EVENTS.GHOST_WAVES) {
            canMove = true;
            canMoveForward = true;
        }
        
        if (!canMove && approachingIntersection && !inIntersection) {
            // Призраки не останавливаются на светофорах
            if (!(car.isGhost && gameState.currentEvent === EVENTS.GHOST_WAVES)) {
                canMoveForward = false;
            }
            
            if (!canMoveForward) {
                // Коррекция позиции уже применена выше, просто отмечаем что машина ждет
                car.isWaiting = true;
                car.waitTime += GAME_CONSTANTS.FRAME_TIME;
                
                if (car.mood !== null) {
                    car.moodTime += GAME_CONSTANTS.FRAME_TIME;
                    const currentMoodLevel = Math.floor(car.moodTime / GAME_CONSTANTS.MOOD_UPDATE_INTERVAL);
                    
                    if (currentMoodLevel > 0 && car.mood < MOOD_LEVEL.ANGRY) {
                        car.mood = Math.min(MOOD_LEVEL.ANGRY, car.mood + currentMoodLevel);
                        car.moodTime = 0;
                    }
                    
                    if (car.mood === MOOD_LEVEL.ANGRY) {
                        if (!frontCar || minFrontDistance >= Infinity) {
                            canMoveForward = true;
                            car.isWaiting = false;
                            car.waitTime = 0;
                            car.kamikazeTime = 0;
                        } else if (car.waitTime > GAME_CONSTANTS.KAMIKAZE_DELAY) {
                            car.kamikazeTime += GAME_CONSTANTS.FRAME_TIME;
                            
                            if (car.kamikazeTime > GAME_CONSTANTS.KAMIKAZE_DELAY) {
                                car.isKamikaze = true;
                                const norm = safeNormalize(frontCar.x - car.x, frontCar.y - car.y);
                                car.x += norm.x * (car.speed * totalSpeedMultiplier * GAME_CONSTANTS.KAMIKAZE_SPEED_MULTIPLIER);
                                car.y += norm.y * (car.speed * totalSpeedMultiplier * GAME_CONSTANTS.KAMIKAZE_SPEED_MULTIPLIER);
                            }
                        }
                    }
                }
                
                continue;
            }
        } else {
            car.isWaiting = false;
            car.waitTime = 0;
            car.kamikazeTime = 0;
            car.isKamikaze = false;
        }
        
        // Камикадзе атака - ИСПРАВЛЕННЫЙ БАГ: безопасное удаление
        // ВАЖНО: Камикадзе может сталкиваться только с машиной впереди в той же полосе
        if (car.isKamikaze && frontCar && frontCarIndex !== -1) {
            // Дополнительная проверка: убеждаемся, что машины в одной полосе
            if (getLaneSide(car.lane) === getLaneSide(frontCar.lane)) {
                const dist = safeDistance(car.x, car.y, frontCar.x, frontCar.y);
                if (dist < (car.size + frontCar.size) / 2) {
                    handleCollision(car, frontCar);
                    // Безопасное удаление: сначала удаляем элемент с большим индексом
                    if (i > frontCarIndex) {
                        carsToRemove.push(i);
                        carsToRemove.push(frontCarIndex);
                    } else {
                        carsToRemove.push(frontCarIndex);
                        carsToRemove.push(i);
                    }
                    continue;
                }
            } else {
                // Если не в одной полосе, отключаем камикадзе
                car.isKamikaze = false;
                car.kamikazeTime = 0;
            }
        }
        
        // Если злой водитель стоит и впереди есть машина — тараним её и взрываемся
        if (car.mood === MOOD_LEVEL.ANGRY && !canMoveForward && frontCar && frontCarIndex !== -1) {
            handleCollision(car, frontCar);
            // Удаляем обе машины безопасно
            if (i > frontCarIndex) {
                carsToRemove.push(i);
                carsToRemove.push(frontCarIndex);
            } else {
                carsToRemove.push(frontCarIndex);
                carsToRemove.push(i);
            }
            continue;
        }
        
        if (!canMoveForward) {
            continue;
        }
        
        // targetX и targetY уже вычислены выше, используем их
        const dx = car.targetX - car.x;
        const dy = car.targetY - car.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        if (distance > 1) {
            const moveSpeed = car.speed * totalSpeedMultiplier;
            
            {
                let moveX = 0;
                let moveY = 0;
                
                switch(car.direction) {
                    case DIRECTION.TOP:
                        moveY = moveSpeed;
                        break;
                    case DIRECTION.BOTTOM:
                        moveY = -moveSpeed;
                        break;
                    case DIRECTION.LEFT:
                        moveX = moveSpeed;
                        break;
                    case DIRECTION.RIGHT:
                        moveX = -moveSpeed;
                        break;
                }
                
                car.x += moveX;
                car.y += moveY;
                
                // После движения снова применяем УСИЛЕННУЮ коррекцию для гарантии центрирования
                switch(car.direction) {
                    case DIRECTION.TOP:
                    case DIRECTION.BOTTOM:
                        const xDiffMove = targetX - car.x;
                        if (Math.abs(xDiffMove) > 0.1) {
                            car.x += xDiffMove * 0.999;  // Усиленная коррекция
                        } else if (Math.abs(xDiffMove) > 0.01) {
                            car.x = targetX;  // Точное позиционирование
                        }
                        break;
                    case DIRECTION.LEFT:
                    case DIRECTION.RIGHT:
                        const yDiffMove = targetY - car.y;
                        if (Math.abs(yDiffMove) > 0.1) {
                            car.y += yDiffMove * 0.999;  // Усиленная коррекция
                        } else if (Math.abs(yDiffMove) > 0.01) {
                            car.y = targetY;  // Точное позиционирование
                        }
                        break;
                }
            }
        } else {
            carsToRemove.push(i);
            continue;
        }
        
        // Обновление настроения
        if (!car.isWaiting && car.mood !== null) {
            if (car.mood > MOOD_LEVEL.HAPPY) {
                car.moodTime += GAME_CONSTANTS.FRAME_TIME;
                if (car.moodTime > GAME_CONSTANTS.MOOD_IMPROVE_INTERVAL) {
                    car.mood = Math.max(MOOD_LEVEL.HAPPY, car.mood - 1);
                    car.moodTime = 0;
                }
            }
        }
        
        // Создание частиц выхлопа
        if (Math.random() < GAME_CONSTANTS.PARTICLE_SPAWN_RATE) {
            createExhaustParticle(car.x, car.y, dx, dy, distance, car.size);
        }
        
        // Проверка коллизий через оптимизированный spatial grid
        // Призраки не проверяются на коллизии - они проходят сквозь все
        if (!isGhost) {
            const potentialCollisions = findPotentialCollisions(car);
            for (const otherCar of potentialCollisions) {
                // Пропускаем призраков - они не сталкиваются ни с кем
                if (otherCar.isGhost && gameState.currentEvent === EVENTS.GHOST_WAVES) {
                    continue;
                }
                
                // СТРОГАЯ ПРОВЕРКА: Пропускаем машины в одной полосе и одном направлении
                if (car.direction === otherCar.direction) {
                    // Проверяем по lane
                    if (getLaneSide(car.lane) === getLaneSide(otherCar.lane)) {
                        continue;  // Одна полоса - НИКОГДА не проверяем коллизию
                    }
                    
                    // Дополнительная проверка по фактическому положению
                    let perpDistance = 0;
                    switch(car.direction) {
                        case DIRECTION.TOP:
                        case DIRECTION.BOTTOM:
                            perpDistance = Math.abs(car.x - otherCar.x);
                            break;
                        case DIRECTION.LEFT:
                        case DIRECTION.RIGHT:
                            perpDistance = Math.abs(car.y - otherCar.y);
                            break;
                    }
                    
                    // УВЕЛИЧЕНА зона безопасности: если машины близко по перпендикулярной оси (в пределах 15px), пропускаем
                    if (perpDistance < 15) {
                        continue;  // В одной полосе - НИКОГДА не проверяем коллизию
                    }
                    
                    // Дополнительная проверка: если машины в одном направлении, проверяем расстояние по оси движения
                    let axisDistance = 0;
                    switch(car.direction) {
                        case DIRECTION.TOP:
                            axisDistance = Math.abs(car.y - otherCar.y);
                            break;
                        case DIRECTION.BOTTOM:
                            axisDistance = Math.abs(car.y - otherCar.y);
                            break;
                        case DIRECTION.LEFT:
                            axisDistance = Math.abs(car.x - otherCar.x);
                            break;
                        case DIRECTION.RIGHT:
                            axisDistance = Math.abs(car.x - otherCar.x);
                            break;
                    }
                    
                    // Если одна машина далеко впереди/сзади другой, они не могут столкнуться
                    const maxCarSize = Math.max(
                        Math.max(car.length || 0, car.width || 0),
                        Math.max(otherCar.length || 0, otherCar.width || 0)
                    );
                    if (axisDistance > maxCarSize + 10) {
                        continue;  // Слишком далеко по оси движения
                    }
                }
                
                // Только после всех проверок вызываем checkCollision
                if (checkCollision(car, otherCar, roadCenterX, roadCenterY, INTERSECTION_SIZE)) {
                    handleCollision(car, otherCar);
                    const otherIndex = cars.indexOf(otherCar);
                    if (otherIndex !== -1 && otherIndex !== i) {
                        if (i > otherIndex) {
                            carsToRemove.push(i);
                            carsToRemove.push(otherIndex);
                        } else {
                            carsToRemove.push(otherIndex);
                            carsToRemove.push(i);
                        }
                    } else {
                        carsToRemove.push(i);
                    }
                    break;
                }
            }
        }
    }
    
    // Безопасное удаление машин (сортировка по убыванию индексов)
    carsToRemove.sort((a, b) => b - a);
    const uniqueIndices = [...new Set(carsToRemove)];
    for (const index of uniqueIndices) {
        if (index >= 0 && index < cars.length) {
            cars.splice(index, 1);
        }
    }
}

// Обработка коллизии
function handleCollision(car1, car2) {
    const collisionX = (car1.x + car2.x) / 2;
    const collisionY = (car1.y + car2.y) / 2;
    createCollisionParticles(collisionX, collisionY);
    
    gameState.lives--;
    gameState.timeWithoutAccident = 0;
    gameState.multiplier = Math.max(1.0, gameState.multiplier - GAME_CONSTANTS.MULTIPLIER_DECREASE_ON_COLLISION);
    
    updateHUD();
    
    if (gameState.lives <= 0) {
        endGame();
    }
}

// Обновление очков
function updateScore() {
    gameState.timeWithoutAccident += GAME_CONSTANTS.FRAME_TIME;
    
    const timeBonus = Math.floor(gameState.timeWithoutAccident / GAME_CONSTANTS.SCORE_UPDATE_INTERVAL);
    gameState.multiplier = GAME_CONSTANTS.INITIAL_MULTIPLIER + timeBonus * GAME_CONSTANTS.MULTIPLIER_INCREASE_PER_INTERVAL;
    
    gameState.score += Math.floor(0.1 * gameState.multiplier);
}

// Обновление HUD
function updateHUD() {
    const livesEl = document.getElementById('lives');
    const scoreEl = document.getElementById('score');
    const multiplierEl = document.getElementById('multiplier');
    const timerEl = document.getElementById('nextEventTimer');
    
    if (livesEl) livesEl.textContent = gameState.lives;
    if (scoreEl) scoreEl.textContent = Math.floor(gameState.score);
    if (multiplierEl) multiplierEl.textContent = `x${gameState.multiplier.toFixed(1)}`;
    
    if (timerEl) {
        if (gameState.currentEvent === EVENTS.NONE) {
            const timeLeft = Math.max(0, Math.ceil((gameState.nextEventTime - Date.now()) / 1000));
            timerEl.textContent = `След. событие: ${timeLeft}с`;
        } else {
            const eventLeft = Math.max(0, Math.ceil((gameState.eventDuration - gameState.eventTime) / 1000));
            timerEl.textContent = `Событие: ${eventLeft}с`;
        }
    }
}

// Рендеринг (упрощенная версия - полный код в rendering.js)
function render() {
    ctx.fillStyle = '#111111';
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    
    drawBackgroundGrid();
    
    ctx.save();
    ctx.translate(CANVAS_SIZE / 2, CANVAS_SIZE / 2);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-CANVAS_SIZE / 2 + camera.x, -CANVAS_SIZE / 2 + camera.y);
    
    // Рисование дорог, декора, перекрестка, светофоров, машин
    drawRoads();
    drawSidewalksAndParks();
    drawHouses();
    drawIntersection();
    drawTrafficLights();
    
    updateParticles();
    drawParticles(ctx);
    
    drawCars();
    
    // Подсветки призраков должны быть внутри трансформации камеры
    if (gameState.currentEvent === EVENTS.GHOST_WAVES) {
        drawGhostHighlights();
    }
    
    ctx.restore();
    
    drawEventOverlays(gameState.currentEvent);
}

// Функции рендеринга (упрощенные версии)
function drawRoads() {
    // Асфальт
    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(HOUSE_SIZE, 0, ROAD_WIDTH, CANVAS_SIZE);
    ctx.fillRect(0, HOUSE_SIZE, CANVAS_SIZE, ROAD_WIDTH);
    
    // Разметка центра
    ctx.strokeStyle = '#3a3a3a';
    ctx.lineWidth = 2;
    ctx.setLineDash([15, 15]);
    ctx.beginPath();
    ctx.moveTo(roadCenterX, -HOUSE_SIZE);
    ctx.lineTo(roadCenterX, CANVAS_SIZE + HOUSE_SIZE);
    ctx.stroke();
    
    ctx.beginPath();
    ctx.moveTo(-HOUSE_SIZE, roadCenterY);
    ctx.lineTo(CANVAS_SIZE + HOUSE_SIZE, roadCenterY);
    ctx.stroke();
    ctx.setLineDash([]);
    
    // Границы игрового поля и зоны спавна (пунктир)
    ctx.save();
    ctx.setLineDash([10, 10]);
    ctx.lineWidth = 1.5;
    
    // Игровая область (видимая карта)
    ctx.strokeStyle = '#444444';
    ctx.strokeRect(0.5, 0.5, CANVAS_SIZE - 1, CANVAS_SIZE - 1);
    
    // Зона спавна
    const spawnOffset = GAME_CONSTANTS.SPAWN_ZONE_DISTANCE;
    ctx.strokeStyle = '#5555aa';
    ctx.strokeRect(-spawnOffset + 0.5, -spawnOffset + 0.5, CANVAS_SIZE + spawnOffset * 2 - 1, CANVAS_SIZE + spawnOffset * 2 - 1);
    
    ctx.restore();
    
    // Бордюры
    ctx.strokeStyle = '#2f2f2f';
    ctx.lineWidth = 3;
    ctx.strokeRect(HOUSE_SIZE, -HOUSE_SIZE, ROAD_WIDTH, CANVAS_SIZE + 2 * HOUSE_SIZE);
    ctx.strokeRect(-HOUSE_SIZE, HOUSE_SIZE, CANVAS_SIZE + 2 * HOUSE_SIZE, ROAD_WIDTH);
}

function drawIntersection() {
    ctx.fillStyle = '#ffffff';
    const crossSize = 8;
    
    for (let x = roadCenterX - INTERSECTION_SIZE / 2; x < roadCenterX + INTERSECTION_SIZE / 2; x += crossSize * 2) {
        ctx.fillRect(x, roadCenterY - INTERSECTION_SIZE / 2, crossSize, 4);
        ctx.fillRect(x, roadCenterY + INTERSECTION_SIZE / 2 - 4, crossSize, 4);
    }
    
    for (let y = roadCenterY - INTERSECTION_SIZE / 2; y < roadCenterY + INTERSECTION_SIZE / 2; y += crossSize * 2) {
        ctx.fillRect(roadCenterX - INTERSECTION_SIZE / 2, y, 4, crossSize);
        ctx.fillRect(roadCenterX + INTERSECTION_SIZE / 2 - 4, y, 4, crossSize);
    }
}

function drawSidewalksAndParks() {
    // Тротуары вдоль дорог
    ctx.fillStyle = '#2c2c2c';
    const sidewalk = 12;
    // Вдоль вертикальной дороги
    ctx.fillRect(HOUSE_SIZE - sidewalk, -HOUSE_SIZE, sidewalk, CANVAS_SIZE + 2 * HOUSE_SIZE);
    ctx.fillRect(HOUSE_SIZE + ROAD_WIDTH, -HOUSE_SIZE, sidewalk, CANVAS_SIZE + 2 * HOUSE_SIZE);
    // Вдоль горизонтальной дороги
    ctx.fillRect(-HOUSE_SIZE, HOUSE_SIZE - sidewalk, CANVAS_SIZE + 2 * HOUSE_SIZE, sidewalk);
    ctx.fillRect(-HOUSE_SIZE, HOUSE_SIZE + ROAD_WIDTH, CANVAS_SIZE + 2 * HOUSE_SIZE, sidewalk);
    
    // Парки/скверы в свободных зонах
    drawPark(-HOUSE_SIZE, -HOUSE_SIZE, HOUSE_SIZE, HOUSE_SIZE);
    drawPark(CANVAS_SIZE, -HOUSE_SIZE, HOUSE_SIZE, HOUSE_SIZE);
    drawPark(-HOUSE_SIZE, CANVAS_SIZE, HOUSE_SIZE, HOUSE_SIZE);
    drawPark(CANVAS_SIZE, CANVAS_SIZE, HOUSE_SIZE, HOUSE_SIZE);
}

function drawPark(x, y, w, h) {
    ctx.save();
    ctx.fillStyle = '#0f3b1f';
    ctx.fillRect(x, y, w, h);
    
    // Текстура травы
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    for (let i = 0; i < 8; i++) {
        ctx.beginPath();
        ctx.moveTo(x + Math.random() * w, y + Math.random() * h);
        ctx.lineTo(x + Math.random() * w, y + Math.random() * h);
        ctx.stroke();
    }
    
    // Деревья
    const trees = 6;
    for (let i = 0; i < trees; i++) {
        const tx = x + 10 + Math.random() * (w - 20);
        const ty = y + 10 + Math.random() * (h - 20);
        ctx.fillStyle = '#14532d';
        ctx.beginPath();
        ctx.arc(tx, ty, 8 + Math.random() * 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#166534';
        ctx.beginPath();
        ctx.arc(tx - 2, ty - 2, 5 + Math.random() * 3, 0, Math.PI * 2);
        ctx.fill();
    }
    
    // Дорожки
    ctx.fillStyle = '#3a3a3a';
    ctx.fillRect(x + w * 0.25, y + h * 0.45, w * 0.5, 6);
    ctx.fillRect(x + w * 0.45, y + h * 0.25, 6, h * 0.5);
    
    ctx.restore();
}

function drawBackgroundGrid() {
    ctx.save();
    ctx.beginPath();
    const step = 40;
    ctx.strokeStyle = 'rgba(80, 100, 130, 0.15)';
    ctx.lineWidth = 1;
    
    for (let x = 0; x <= CANVAS_SIZE; x += step) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, CANVAS_SIZE);
    }
    for (let y = 0; y <= CANVAS_SIZE; y += step) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(CANVAS_SIZE, y + 0.5);
    }
    ctx.stroke();
    ctx.restore();
}

function drawHouses() {
    const houseColor = '#1a1a1a';
    const roofColor = '#0f0f0f';
    const gridSize = 9;
    
    drawHouse(0, 0, HOUSE_SIZE, houseColor, roofColor, gridSize);
    drawHouse(CANVAS_SIZE - HOUSE_SIZE, 0, HOUSE_SIZE, houseColor, roofColor, gridSize);
    drawHouse(0, CANVAS_SIZE - HOUSE_SIZE, HOUSE_SIZE, houseColor, roofColor, gridSize);
    drawHouse(CANVAS_SIZE - HOUSE_SIZE, CANVAS_SIZE - HOUSE_SIZE, HOUSE_SIZE, houseColor, roofColor, gridSize);
    
    // Декор: продолжение карты по краям
    drawHouse(-HOUSE_SIZE, 0, HOUSE_SIZE, houseColor, roofColor, gridSize);
    drawHouse(CANVAS_SIZE, 0, HOUSE_SIZE, houseColor, roofColor, gridSize);
    drawHouse(-HOUSE_SIZE, CANVAS_SIZE - HOUSE_SIZE, HOUSE_SIZE, houseColor, roofColor, gridSize);
    drawHouse(CANVAS_SIZE, CANVAS_SIZE - HOUSE_SIZE, HOUSE_SIZE, houseColor, roofColor, gridSize);
    // Продление вперед и назад
    drawHouse(0, -HOUSE_SIZE, HOUSE_SIZE, houseColor, roofColor, gridSize);
    drawHouse(CANVAS_SIZE - HOUSE_SIZE, -HOUSE_SIZE, HOUSE_SIZE, houseColor, roofColor, gridSize);
    drawHouse(0, CANVAS_SIZE, HOUSE_SIZE, houseColor, roofColor, gridSize);
    drawHouse(CANVAS_SIZE - HOUSE_SIZE, CANVAS_SIZE, HOUSE_SIZE, houseColor, roofColor, gridSize);
}

function drawHouse(houseX, houseY, houseSize, houseColor, roofColor, gridSize) {
    ctx.fillStyle = houseColor;
    ctx.fillRect(houseX, houseY, houseSize, houseSize);
    
    ctx.fillStyle = roofColor;
    ctx.fillRect(houseX, houseY, houseSize, houseSize * 0.1);
    
    const padding = 8;
    const spacing = 5;
    const windowSize = (houseSize - padding * 2 - spacing * (gridSize - 1)) / gridSize;
    const timeHash = Math.floor(Date.now() / GAME_CONSTANTS.WINDOW_UPDATE_INTERVAL);
    const windowColors = ['#f5a524', '#f59e0b', '#fbbf24', '#fcd34d', '#fef3c7'];
    
    for (let i = 0; i < gridSize; i++) {
        for (let j = 0; j < gridSize; j++) {
            const x = houseX + padding + i * (windowSize + spacing);
            const y = houseY + padding + j * (windowSize + spacing);
            const seed = (houseX + houseY + i * 17 + j * 29 + timeHash * 11);
            const randomVal = Math.sin(seed) * 10000 - Math.floor(Math.sin(seed) * 10000);
            const colorIndex = Math.floor(randomVal * windowColors.length) % windowColors.length;
            const isLit = randomVal > 0.55;
            ctx.fillStyle = isLit ? windowColors[Math.abs(colorIndex)] : '#0c0c0c';
            ctx.fillRect(x, y, windowSize, windowSize);
        }
    }
}

function drawTrafficLights() {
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
        
        let color;
        if (gameState.currentEvent === EVENTS.COLOR_BLINDNESS) {
            color = '#eab308';
        } else {
            color = light.state === TRAFFIC_LIGHT.GREEN ? '#22c55e' : '#ef4444';
        }
        
        ctx.fillStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = 10;
        
        if (dir === DIRECTION.TOP || dir === DIRECTION.BOTTOM) {
            ctx.fillRect(pos.x - 10, pos.y - 2, 20, 4);
        } else {
            ctx.fillRect(pos.x - 2, pos.y - 10, 4, 20);
        }
        
        ctx.shadowBlur = 0;
        ctx.restore();
    }
}

function drawCars() {
    // Сначала рисуем машины и эффекты, затем отдельным проходом пузыри
    const carsForBubbles = [];
    
    for (const car of cars) {
        ctx.save();
        
        if (car.isGhost) {
            ctx.globalAlpha = 0.6; // полупрозрачные призраки
        }
        
        // Предварительная аура злости (до поворота)
        if (car.mood === MOOD_LEVEL.ANGRY) {
            const pulse = 1 - ((car.angryDuration % 1000) / 1000);
            const baseRadius = Math.max(car.length, car.width) * 0.9;
            const radius = baseRadius + pulse * 12;
            const alpha = 0.35 * (1 - pulse);
            ctx.beginPath();
            ctx.arc(car.x, car.y, radius, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(239, 68, 68, ${alpha})`;
            ctx.fill();
        }
        
        const dx = car.targetX - car.x;
        const dy = car.targetY - car.y;
        const angle = Math.atan2(dy, dx);
        
        ctx.translate(car.x, car.y);
        ctx.rotate(angle);
        
        const w = car.length;
        const h = car.width;
        
        let shouldFlash = false;
        if (car.mood === MOOD_LEVEL.ANGRY && 
            car.kamikazeTime > GAME_CONSTANTS.KAMIKAZE_WARNING_START && 
            car.kamikazeTime < GAME_CONSTANTS.KAMIKAZE_WARNING_END) {
            shouldFlash = Math.sin(Date.now() / 100) > 0;
        }
        
        // Для призраков - светящийся эффект
        if (car.isGhost) {
            ctx.shadowColor = 'rgba(56, 189, 248, 0.9)'; // яркий циан
            ctx.shadowBlur = 20;
            ctx.fillStyle = car.color;
        } else {
            ctx.fillStyle = shouldFlash ? '#ff0000' : car.color;
            ctx.shadowColor = shouldFlash ? '#ff0000' : 'black';
            ctx.shadowBlur = shouldFlash ? 15 : 5;
        }
        ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.shadowBlur = 0;
        
        // Детализация машин (улучшено)
        if (car.roofColor) {
            ctx.fillStyle = car.roofColor;
            ctx.fillRect(-w / 3, -h / 3, (2 * w) / 3, (2 * h) / 3);
        }
        
        switch (car.type) {
            case CAR_TYPE.SPORTS:
                ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
                ctx.fillRect(-w / 2, -2, w, 4);
                ctx.fillRect(-w / 4, -h / 2, w / 2, 3);
                break;
            case CAR_TYPE.TAXI:
                ctx.fillStyle = '#000000';
                const checkSize = 4;
                for (let cx = -w/2 + 4; cx < w/2 - 4; cx += checkSize * 2) {
                    ctx.fillRect(cx, -h/4, checkSize, checkSize);
                }
                break;
            case CAR_TYPE.BUS:
                ctx.fillStyle = 'rgba(100, 150, 200, 0.35)';
                for (let wx = -w/2 + 4; wx < w/2 - 4; wx += 8) {
                    ctx.fillRect(wx, -h/2 + 2, 6, h - 4);
                }
                ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
                ctx.fillRect(-w/2, -h/4, w, 2);
                ctx.fillRect(-w/2, h/4 - 2, w, 2);
                break;
            case CAR_TYPE.TRUCK:
                ctx.fillStyle = '#111827';
                ctx.fillRect(-w / 2, -h / 2, w * 0.35, h);
                ctx.fillStyle = '#94a3b8';
                ctx.fillRect(-w / 2 + 2, -h / 2 + 2, w * 0.3, h - 4);
                break;
            case CAR_TYPE.PICKUP:
                ctx.fillStyle = '#1f2937';
                ctx.fillRect(w * 0.05, -h / 2 + 2, w * 0.4, h - 4);
                break;
            case CAR_TYPE.POLICE:
                ctx.fillStyle = '#1e3a8a';
                ctx.fillRect(-w/2 + 2, -h/2 + 2, w - 4, h/3);
                ctx.fillStyle = '#ef4444';
                ctx.fillRect(-w/6, -h/2 + 2, w/3, h/8);
                ctx.fillStyle = '#38bdf8';
                ctx.fillRect(-w/6, -h/2 + 2 + h/8, w/3, h/8);
                break;
            case CAR_TYPE.SUV:
                ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
                ctx.fillRect(-w/2 + 2, -h/2 + 2, w - 4, h/2);
                break;
            case CAR_TYPE.VAN:
                ctx.fillStyle = 'rgba(147, 197, 253, 0.35)';
                ctx.fillRect(-w/2 + 3, -h/2 + 3, w - 6, h - 6);
                break;
            case CAR_TYPE.MINI:
                ctx.fillStyle = 'rgba(110, 231, 183, 0.4)';
                ctx.fillRect(-w/3, -h/3, (2*w)/3, (2*h)/3);
                break;
            default:
                break;
        }
        
        ctx.fillStyle = '#facc15';
        ctx.fillRect(w / 2 - 1, -h / 2 + 1, 1, 4);
        ctx.fillRect(w / 2 - 1, h / 2 - 5, 1, 4);
        
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-w / 2, -h / 2 + 1, 1, 4);
        ctx.fillRect(-w / 2, h / 2 - 5, 1, 4);
        
        ctx.restore();
        
        if (car.mood !== null) {
            carsForBubbles.push(car);
        }
    }
    
    // Второй проход: рисуем пузыри поверх всех машин
    for (const car of carsForBubbles) {
        drawMoodBubble(car);
    }
}

function drawMoodBubble(car) {
    ctx.save();
    
    const bubbleX = car.x;
    const bubbleY = car.y - car.length / 2 - 35;
    const bubbleWidth = 70;
    const bubbleHeight = 34;
    
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    
    const rectX = Math.floor(bubbleX - bubbleWidth/2);
    const rectY = Math.floor(bubbleY - bubbleHeight);
    ctx.fillRect(rectX, rectY, bubbleWidth, bubbleHeight);
    ctx.strokeRect(rectX, rectY, bubbleWidth, bubbleHeight);
    
    ctx.beginPath();
    ctx.moveTo(Math.floor(bubbleX - 8), Math.floor(bubbleY));
    ctx.lineTo(Math.floor(bubbleX), Math.floor(bubbleY + 8));
    ctx.lineTo(Math.floor(bubbleX + 8), Math.floor(bubbleY));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    
    if (MOOD_EMOJIS[car.mood]) {
        ctx.font = '20px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#000000';
        ctx.fillText(MOOD_EMOJIS[car.mood], bubbleX, bubbleY - bubbleHeight/2);
    }
    
    if (car.mood === MOOD_LEVEL.ANGRY && car.kamikazeTime > GAME_CONSTANTS.KAMIKAZE_WARNING_START) {
        const timeLeft = Math.ceil((GAME_CONSTANTS.KAMIKAZE_DELAY - car.kamikazeTime) / 1000);
        ctx.font = '10px Arial';
        ctx.fillStyle = '#ff0000';
        ctx.fillText(`${timeLeft}с`, bubbleX, bubbleY - bubbleHeight/2 + 12);
    }
    
    ctx.restore();
}

function drawNeonOutlines() {
    ctx.strokeStyle = '#4a6a7a';
    ctx.lineWidth = 2;
    ctx.shadowBlur = 12;
    ctx.shadowColor = '#4a6a7a';
    
    ctx.strokeRect(HOUSE_SIZE, 0, ROAD_WIDTH, CANVAS_SIZE);
    ctx.strokeRect(0, HOUSE_SIZE, CANVAS_SIZE, ROAD_WIDTH);
    
    for (const car of cars) {
        ctx.strokeStyle = car.color;
        ctx.shadowColor = car.color;
        ctx.shadowBlur = 8;
        ctx.strokeRect(car.x - car.size / 2, car.y - car.size / 2, car.size, car.size);
    }
    
    ctx.shadowBlur = 0;
}

function drawEventOverlays(currentEvent) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    
    if (currentEvent === EVENTS.DARKNESS) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.9)';
        ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    }
    
    if (currentEvent === EVENTS.FOG) {
        ctx.globalAlpha = 0.85;
        ctx.filter = 'blur(8px)';
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    }
    
    ctx.restore();
}

function drawGhostHighlights() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    
    for (const car of cars) {
        if (!car.isGhost) continue;
        const size = Math.max(car.length, car.width) + 10;
        
        // Внешняя светящаяся обводка
        ctx.strokeStyle = 'rgba(56, 189, 248, 1.0)'; // яркий циан
        ctx.lineWidth = 3;
        ctx.shadowColor = 'rgba(56, 189, 248, 1.0)';
        ctx.shadowBlur = 20;
        ctx.strokeRect(car.x - size/2, car.y - size/2, size, size);
        
        // Внутреннее свечение
        ctx.fillStyle = 'rgba(56, 189, 248, 0.15)';
        ctx.fillRect(car.x - size/2, car.y - size/2, size, size);
        
        // Пульсирующий эффект
        const pulse = Math.sin(Date.now() * 0.005) * 0.1 + 0.9;
        ctx.strokeStyle = `rgba(56, 189, 248, ${pulse * 0.6})`;
        ctx.lineWidth = 2;
        ctx.shadowBlur = 15;
        ctx.strokeRect(car.x - size/2 - 2, car.y - size/2 - 2, size + 4, size + 4);
    }
    
    ctx.shadowBlur = 0;
    ctx.restore();
}

// Игровой цикл
function gameLoop() {
    if (!gameState.running) return;
    
    updateButtonColors();
    spawnCars();
    updateCars();
    updateEvents(gameState, document.getElementById('event-warning'));
    updateScore();
    render();
    updateHUD();
    
    requestAnimationFrame(gameLoop);
}

// Начало игры
window.startGame = function() {
    const startScreen = document.getElementById('startScreen');
    if (startScreen) startScreen.classList.add('hidden');
    const panelGuide = document.getElementById('panelGuide');
    const panelEvents = document.getElementById('panelEvents');
    if (panelGuide) panelGuide.classList.add('hidden');
    if (panelEvents) panelEvents.classList.add('hidden');
    
    gameState.running = true;
    gameState.lives = GAME_CONSTANTS.INITIAL_LIVES;
    gameState.score = GAME_CONSTANTS.INITIAL_SCORE;
    gameState.multiplier = GAME_CONSTANTS.INITIAL_MULTIPLIER;
    gameState.timeWithoutAccident = 0;
    gameState.currentEvent = EVENTS.NONE;
    gameState.gameStartTime = Date.now();
    gameState.lastEventTime = Date.now();
    gameState.nextEventTime = Date.now() + GAME_CONSTANTS.FIRST_EVENT_DELAY;
    gameState.adminControls.speedMultiplier = 1;
    gameState.adminControls.spawnMultiplier = 1;
    gameState.adminControls.forcedEvent = EVENTS.NONE;
    
    cars = [];
    clearParticles();
    
    for (let dir = 0; dir < 4; dir++) {
        trafficLights[dir] = { state: TRAFFIC_LIGHT.RED, yellowTime: 0 };
    }
    trafficLights[DIRECTION.TOP].state = TRAFFIC_LIGHT.GREEN;
    
    updateHUD();
    gameLoop();
};

// Панели стартового экрана
function togglePanel(panelId) {
    const guide = document.getElementById('panelGuide');
    const events = document.getElementById('panelEvents');
    if (guide) guide.classList.add('hidden');
    if (events) events.classList.add('hidden');
    
    const target = document.getElementById(panelId);
    if (target) target.classList.toggle('hidden');
}

// Перетаскивание панелей (без масштабирования)
const panelStates = {};

function initPanelDragging(panelId) {
    const panel = document.getElementById(panelId);
    const header = document.getElementById(panelId + 'Header');
    
    if (!panel || !header) return;
    
    // Если уже инициализировано, пропускаем
    if (panelStates[panelId]) return;
    
    panelStates[panelId] = {
        isDragging: false,
        startX: 0,
        startY: 0,
        offsetX: 0,
        offsetY: 0
    };
    
    const state = panelStates[panelId];
    
    // Перетаскивание
    header.addEventListener('mousedown', (e) => {
        if (e.target.classList.contains('panel-close')) return;
        state.isDragging = true;
        state.startX = e.clientX;
        state.startY = e.clientY;
        
        const currentTransform = panel.style.transform;
        if (currentTransform) {
            const translateMatch = currentTransform.match(/translate\(calc\(-50% \+ (-?\d+(?:\.\d+)?)px\),\s*(-?\d+(?:\.\d+)?)px\)/);
            if (translateMatch) {
                state.offsetX = parseFloat(translateMatch[1]);
                state.offsetY = parseFloat(translateMatch[2]);
            }
        }
    });
    
    const handleMouseMove = (e) => {
        if (state.isDragging) {
            e.preventDefault();
            e.stopPropagation();
            const dx = e.clientX - state.startX;
            const dy = e.clientY - state.startY;
            
            const newOffsetX = state.offsetX + dx;
            const newOffsetY = state.offsetY + dy;
            
            panel.style.transform = `translate(calc(-50% + ${newOffsetX}px), ${newOffsetY}px)`;
        }
    };
    
    const handleMouseUp = (e) => {
        if (state.isDragging) {
            const dx = e.clientX - state.startX;
            const dy = e.clientY - state.startY;
            state.offsetX += dx;
            state.offsetY += dy;
        }
        state.isDragging = false;
    };
    
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
}

// Масштабирование и панорамирование всего сайта (start-screen)
let startScreenState = {
    isPanning: false,
    startX: 0,
    startY: 0,
    offsetX: 0,
    offsetY: 0,
    scale: 1
};

// Обновление позиции сетки относительно start-screen
function updateGridPosition() {
    const startScreen = document.getElementById('startScreen');
    const grid = document.querySelector('.start-screen-grid');
    
    if (!startScreen || !grid) return;
    
    const rect = startScreen.getBoundingClientRect();
    const top = rect.top;
    const left = rect.left;
    const width = rect.width;
    const height = rect.height;
    
    // Обновляем clip-path чтобы сетка была видна только внутри квадрата
    grid.style.clipPath = `polygon(${left}px ${top}px, ${left + width}px ${top}px, ${left + width}px ${top + height}px, ${left}px ${top + height}px)`;
}

function initStartScreenPanZoom() {
    const startScreen = document.getElementById('startScreen');
    if (!startScreen) return;
    
    // Обновляем сетку при изменении размера окна
    window.addEventListener('resize', updateGridPosition);
    
    // Панорамирование (перетаскивание)
    startScreen.addEventListener('mousedown', (e) => {
        // Не начинаем панорамирование если кликнули на интерактивные элементы
        if (e.target.closest('.menu-window, .draggable-panel, button, .panel-close')) return;
        
        startScreenState.isPanning = true;
        startScreenState.startX = e.clientX;
        startScreenState.startY = e.clientY;
    });
    
    const updateTransform = () => {
        startScreen.style.transform = `translate(${startScreenState.offsetX}px, ${startScreenState.offsetY}px) scale(${startScreenState.scale})`;
        // Обновляем позицию сетки после изменения трансформации
        requestAnimationFrame(updateGridPosition);
    };
    
    document.addEventListener('mousemove', (e) => {
        if (startScreenState.isPanning) {
            e.preventDefault();
            const dx = e.clientX - startScreenState.startX;
            const dy = e.clientY - startScreenState.startY;
            
            const newOffsetX = startScreenState.offsetX + dx;
            const newOffsetY = startScreenState.offsetY + dy;
            
            startScreen.style.transform = `translate(${newOffsetX}px, ${newOffsetY}px) scale(${startScreenState.scale})`;
            requestAnimationFrame(updateGridPosition);
        }
    });
    
    document.addEventListener('mouseup', (e) => {
        if (startScreenState.isPanning) {
            const dx = e.clientX - startScreenState.startX;
            const dy = e.clientY - startScreenState.startY;
            startScreenState.offsetX += dx;
            startScreenState.offsetY += dy;
            updateGridPosition();
        }
        startScreenState.isPanning = false;
    });
    
    // Масштабирование колесиком мыши
    startScreen.addEventListener('wheel', (e) => {
        // Не масштабируем если наведены на интерактивные элементы
        if (e.target.closest('.menu-window, .draggable-panel, button, .panel-close')) return;
        
        e.preventDefault();
        e.stopPropagation();
        
        const delta = e.deltaY > 0 ? -0.1 : 0.1;
        startScreenState.scale = Math.max(0.5, Math.min(2.0, startScreenState.scale + delta));
        
        updateTransform();
    }, { passive: false });
    
    // Инициализируем позицию сетки
    updateGridPosition();
}

// Перетаскивание окна меню
function initMenuDragging() {
    const menuWindow = document.getElementById('menuWindow');
    const menuHeader = document.getElementById('menuHeader');
    const startScreen = document.getElementById('startScreen');
    
    if (!menuWindow || !menuHeader || !startScreen) return;
    
    let isDragging = false;
    let startX;
    let startY;
    let offsetX = 0;
    let offsetY = 0;
    
    menuHeader.addEventListener('mousedown', dragStart);
    document.addEventListener('mousemove', drag);
    document.addEventListener('mouseup', dragEnd);
    
    function getBounds() {
        // Получаем внутренние размеры start-screen (без border)
        const screenWidth = startScreen.clientWidth;
        const screenHeight = startScreen.clientHeight;
        const windowRect = menuWindow.getBoundingClientRect();
        const windowWidth = windowRect.width;
        const windowHeight = windowRect.height;
        
        // Центр экрана (начальная позиция окна)
        const screenCenterX = screenWidth / 2;
        const screenCenterY = screenHeight / 2;
        
        // Максимальное смещение, при котором окно еще не выходит за границы
        // Левый край окна не должен быть меньше 0
        // Правый край окна не должен быть больше screenWidth
        const maxOffsetX = screenCenterX - windowWidth / 2;
        const maxOffsetY = screenCenterY - windowHeight / 2;
        const minOffsetX = -(screenCenterX - windowWidth / 2);
        const minOffsetY = -(screenCenterY - windowHeight / 2);
        
        return { minX: minOffsetX, maxX: maxOffsetX, minY: minOffsetY, maxY: maxOffsetY };
    }
    
    function dragStart(e) {
        if (e.target === menuHeader || menuHeader.contains(e.target)) {
            isDragging = true;
            startX = e.clientX;
            startY = e.clientY;
            
            const currentTransform = menuWindow.style.transform;
            if (currentTransform && currentTransform !== 'translate(-50%, -50%)') {
                const match = currentTransform.match(/translate\(calc\(-50% \+ (-?\d+(?:\.\d+)?)px\),\s*calc\(-50% \+ (-?\d+(?:\.\d+)?)px\)\)/);
                if (match) {
                    offsetX = parseFloat(match[1]);
                    offsetY = parseFloat(match[2]);
                }
            }
        }
    }
    
    function drag(e) {
        if (isDragging) {
            e.preventDefault();
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            
            let newOffsetX = offsetX + dx;
            let newOffsetY = offsetY + dy;
            
            // Ограничиваем перемещение границами start-screen
            const bounds = getBounds();
            newOffsetX = Math.max(bounds.minX, Math.min(bounds.maxX, newOffsetX));
            newOffsetY = Math.max(bounds.minY, Math.min(bounds.maxY, newOffsetY));
            
            menuWindow.style.transform = `translate(calc(-50% + ${newOffsetX}px), calc(-50% + ${newOffsetY}px))`;
        }
    }
    
    function dragEnd(e) {
        if (isDragging) {
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            
            let newOffsetX = offsetX + dx;
            let newOffsetY = offsetY + dy;
            
            // Ограничиваем перемещение границами start-screen
            const bounds = getBounds();
            newOffsetX = Math.max(bounds.minX, Math.min(bounds.maxX, newOffsetX));
            newOffsetY = Math.max(bounds.minY, Math.min(bounds.maxY, newOffsetY));
            
            offsetX = newOffsetX;
            offsetY = newOffsetY;
        }
        isDragging = false;
    }
}

window.openGuide = function() {
    const panel = document.getElementById('panelGuide');
    const eventsPanel = document.getElementById('panelEvents');
    if (panel) {
        // Закрываем другую панель
        if (eventsPanel) eventsPanel.classList.add('hidden');
        // Сбрасываем позицию
        panel.style.transform = 'translate(-50%, 0)';
        if (panelStates['panelGuide']) {
            panelStates['panelGuide'].offsetX = 0;
            panelStates['panelGuide'].offsetY = 0;
        }
        panel.classList.remove('hidden');
        initPanelDragging('panelGuide');
    }
};

window.openEvents = function() {
    const panel = document.getElementById('panelEvents');
    const guidePanel = document.getElementById('panelGuide');
    if (panel) {
        // Закрываем другую панель
        if (guidePanel) guidePanel.classList.add('hidden');
        // Сбрасываем позицию
        panel.style.transform = 'translate(-50%, 0)';
        if (panelStates['panelEvents']) {
            panelStates['panelEvents'].offsetX = 0;
            panelStates['panelEvents'].offsetY = 0;
        }
        panel.classList.remove('hidden');
        initPanelDragging('panelEvents');
    }
};

window.closePanel = function(panelId) {
    const panel = document.getElementById(panelId);
    if (panel) {
        panel.classList.add('hidden');
    }
};

// Админ панель
window.toggleAdminPanel = function() {
    const panel = document.getElementById('adminPanel');
    if (!panel) return;
    panel.classList.toggle('hidden');
};

window.applyAdminSettings = function() {
    const speedInput = document.getElementById('adminSpeed');
    const spawnInput = document.getElementById('adminSpawn');
    const eventSelect = document.getElementById('adminEvent');
    const warningEl = document.getElementById('event-warning');
    
    if (speedInput) {
        const val = parseFloat(speedInput.value);
        if (!isNaN(val)) {
            gameState.adminControls.speedMultiplier = val;
        }
    }
    if (spawnInput) {
        const val = parseFloat(spawnInput.value);
        if (!isNaN(val)) {
            gameState.adminControls.spawnMultiplier = val;
        }
    }
    if (eventSelect) {
        const val = eventSelect.value;
        forceEventFromAdmin(val, warningEl);
    }
};

function forceEventFromAdmin(eventKey, warningEl) {
    if (!warningEl) return;
    if (eventKey === 'none') {
        gameState.currentEvent = EVENTS.NONE;
        gameState.eventTime = 0;
        gameState.eventDuration = 0;
        gameState.nextEventTime = Date.now() + GAME_CONSTANTS.FIRST_EVENT_DELAY;
        warningEl.classList.add('hidden');
        gameState.adminControls.forcedEvent = EVENTS.NONE;
        return;
    }
    
    const mapped = Object.values(EVENTS).find(e => e === eventKey);
    if (!mapped) return;
    
    gameState.currentEvent = mapped;
    gameState.eventTime = 0;
    gameState.eventDuration = GAME_CONSTANTS.EVENT_DURATION_MIN + 
                             Math.random() * (GAME_CONSTANTS.EVENT_DURATION_MAX - GAME_CONSTANTS.EVENT_DURATION_MIN);
    gameState.adminControls.forcedEvent = mapped;
    
    const name = EVENT_DISPLAY_NAMES[mapped] || mapped;
    warningEl.textContent = `⚠ ${name}`;
    warningEl.classList.remove('hidden');
}

// Конец игры
function endGame() {
    gameState.running = false;
    const finalScoreEl = document.getElementById('finalScore');
    if (finalScoreEl) finalScoreEl.textContent = Math.floor(gameState.score);
    const gameOverEl = document.getElementById('gameOver');
    if (gameOverEl) gameOverEl.classList.remove('hidden');
}

// Инициализация
function init() {
    trafficLights[DIRECTION.TOP].state = TRAFFIC_LIGHT.GREEN;
    
    document.addEventListener('keydown', handleKeyPress);
    canvas.addEventListener('wheel', handleWheel, { passive: false });
    canvas.addEventListener('mousedown', handleMouseDown);
    canvas.addEventListener('mousemove', handleMouseMove);
    canvas.addEventListener('mouseup', handleMouseUp);
    canvas.addEventListener('mouseleave', handleMouseUp);
    
    const adminSpeed = document.getElementById('adminSpeed');
    const adminSpawn = document.getElementById('adminSpawn');
    const adminSpeedValue = document.getElementById('adminSpeedValue');
    const adminSpawnValue = document.getElementById('adminSpawnValue');
    const adminEvent = document.getElementById('adminEvent');
    
    if (adminSpeed && adminSpeedValue) {
        adminSpeed.addEventListener('input', () => {
            adminSpeedValue.textContent = `${parseFloat(adminSpeed.value).toFixed(1)}x`;
        });
    }
    if (adminSpawn && adminSpawnValue) {
        adminSpawn.addEventListener('input', () => {
            adminSpawnValue.textContent = `${parseFloat(adminSpawn.value).toFixed(1)}x`;
        });
    }
    
    const startScreen = document.getElementById('startScreen');
    if (startScreen) startScreen.classList.remove('hidden');
    
    // Инициализация перетаскивания меню
    initMenuDragging();
    
    // Инициализация панорамирования и масштабирования start-screen
    initStartScreenPanZoom();
    
    // Инициализация панелей (обработчики будут готовы при открытии)
    initPanelDragging('panelGuide');
    initPanelDragging('panelEvents');
    
    // Обновляем позицию сетки после загрузки
    setTimeout(updateGridPosition, 100);
}

// Запуск при загрузке
init();


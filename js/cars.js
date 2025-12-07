// Логика работы с машинами

import { 
    DIRECTION, 
    CAR_TYPE, 
    MOOD_LEVEL, 
    GAME_CONSTANTS,
    CANVAS_SIZE,
    ROAD_WIDTH,
    HOUSE_SIZE
} from './config.js';
import { isValidCar, isValidNumber, getLaneSide, getLaneCenterOffset } from './utils.js';

/**
 * Получает случайный тип машины
 * @returns {Object}
 */
export function getRandomCarType() {
    const rand = Math.random();
    if (rand < 0.20) return CAR_TYPE.NORMAL;
    if (rand < 0.34) return CAR_TYPE.TAXI;
    if (rand < 0.44) return CAR_TYPE.SPORTS;
    if (rand < 0.52) return CAR_TYPE.TRUCK;
    if (rand < 0.62) return CAR_TYPE.VAN;
    if (rand < 0.70) return CAR_TYPE.MINI;
    if (rand < 0.76) return CAR_TYPE.BUS;
    if (rand < 0.86) return CAR_TYPE.SUV;
    if (rand < 0.93) return CAR_TYPE.PICKUP;
    return CAR_TYPE.POLICE;
}

/**
 * Получает доступные полосы для направления
 * Полосы: 0 - левая сторона (от разметки до края), 1 - правая сторона
 * @param {number} direction - Направление
 * @returns {Array<number>}
 */
function getAvailableLanes(direction) {
    switch(direction) {
        case DIRECTION.TOP:
            // Сверху вниз - левая половина дороги
            return [0];
        case DIRECTION.BOTTOM:
            // Снизу вверх - правая половина дороги
            return [1];
        case DIRECTION.LEFT:
            // Слева направо - нижняя половина (правая сторона дороги)
            return [1];
        case DIRECTION.RIGHT:
            // Справа налево - верхняя половина (левая сторона дороги)
            return [0];
        default:
            return [];
    }
}

/**
 * Проверяет, находится ли машина на дороге
 * @param {Object} car - Машина
 * @param {number} direction - Направление
 * @returns {boolean}
 */
function isCarOnRoad(car, direction) {
    if (!isValidCar(car)) return false;
    
    switch(direction) {
        case DIRECTION.TOP:
        case DIRECTION.BOTTOM:
            const roadLeft = HOUSE_SIZE;
            const roadRight = HOUSE_SIZE + ROAD_WIDTH;
            return car.x >= roadLeft && car.x <= roadRight && 
                   car.y >= -50 && car.y <= CANVAS_SIZE + 50;
        case DIRECTION.LEFT:
        case DIRECTION.RIGHT:
            const roadTop = HOUSE_SIZE;
            const roadBottom = HOUSE_SIZE + ROAD_WIDTH;
            return car.y >= roadTop && car.y <= roadBottom && 
                   car.x >= -50 && car.x <= CANVAS_SIZE + 50;
        default:
            return false;
    }
}

/**
 * Проверяет, находится ли машина на правильной полосе
 * @param {Object} car - Машина
 * @param {number} direction - Направление
 * @param {number} roadCenterX - Центр дороги по X
 * @param {number} roadCenterY - Центр дороги по Y
 * @returns {boolean}
 */
function isCarOnCorrectLane(car, direction, roadCenterX, roadCenterY) {
    if (!isValidCar(car)) return false;
    
    // Центр полосы теперь середина половины дороги (от разметки до края)
    const expectedLaneOffset = getLaneCenterOffset(car.lane);
    
    let actualLaneOffset = 0;
    
    switch(direction) {
        case DIRECTION.TOP:
        case DIRECTION.BOTTOM:
            actualLaneOffset = car.x - roadCenterX;
            break;
        case DIRECTION.LEFT:
        case DIRECTION.RIGHT:
            actualLaneOffset = car.y - roadCenterY;
            break;
        default:
            return false;
    }
    
    // Более строгая проверка - допускаем отклонение не более 8px от центра полосы
    return Math.abs(actualLaneOffset - expectedLaneOffset) < 8;
}

/**
 * Получает занятые полосы для направления
 * Для вертикальных направлений (TOP/BOTTOM): полоса считается занятой только если в зоне спавна уже есть машина
 * Для горизонтальных направлений (LEFT/RIGHT): полоса считается занятой если на всей дороге уже есть машина
 * Это позволяет машинам выстраиваться в очередь по вертикали, но ограничивает горизонтальные ряды одной машиной
 * @param {Array} cars - Массив всех машин
 * @param {number} direction - Направление
 * @returns {Set<number>}
 */
export function getOccupiedLanes(cars, direction) {
    const occupiedLanes = new Set();
    const roadCenterX = HOUSE_SIZE + ROAD_WIDTH / 2;
    const roadCenterY = HOUSE_SIZE + ROAD_WIDTH / 2;
    
    if (!Array.isArray(cars)) return occupiedLanes;
    
    // Зона спавна - начало дороги (где появляются новые машины)
    const spawnZoneDistance = GAME_CONSTANTS.SPAWN_ZONE_DISTANCE;
    
    for (const car of cars) {
        if (!isValidCar(car) || car.direction !== direction) continue;
        
        let shouldCheckLane = false;
        
        // Проверяем только зону спавна для всех направлений
        let isInSpawnZone = false;
        switch(direction) {
            case DIRECTION.TOP:
                isInSpawnZone = car.y >= -50 && car.y < spawnZoneDistance;
                break;
            case DIRECTION.BOTTOM:
                isInSpawnZone = car.y <= CANVAS_SIZE + 50 && car.y > CANVAS_SIZE - spawnZoneDistance;
                break;
            case DIRECTION.LEFT:
                isInSpawnZone = car.x >= -50 && car.x < spawnZoneDistance;
                break;
            case DIRECTION.RIGHT:
                isInSpawnZone = car.x <= CANVAS_SIZE + 50 && car.x > CANVAS_SIZE - spawnZoneDistance;
                break;
        }
        
        shouldCheckLane = isInSpawnZone && 
                          isCarOnRoad(car, direction) && 
                          isCarOnCorrectLane(car, direction, roadCenterX, roadCenterY);
        
        // Если условия выполнены - полоса занята
        if (shouldCheckLane) {
            occupiedLanes.add(getLaneSide(car.lane));
        }
    }
    
    return occupiedLanes;
}

/**
 * Создает машину
 * @param {number} direction - Направление
 * @param {Array} existingCars - Существующие машины
 * @returns {Object|null}
 */
export function createCar(direction, existingCars = []) {
    if (!isValidNumber(direction) || direction < 0 || direction > 3) {
        return null;
    }
    
    const carType = getRandomCarType();
    const availableLanes = getAvailableLanes(direction);
    const occupiedLanes = getOccupiedLanes(existingCars, direction);
    const freeLanes = availableLanes.filter(lane => !occupiedLanes.has(lane));
    
    if (freeLanes.length === 0) {
        return null;
    }
    
    const lane = freeLanes[Math.floor(Math.random() * freeLanes.length)];
    const roadCenterX = HOUSE_SIZE + ROAD_WIDTH / 2;
    const roadCenterY = HOUSE_SIZE + ROAD_WIDTH / 2;
    
    // Центрируем машину по середине половины дороги (от разметки до края)
    // lane 0 - левая сторона, lane 1 - правая сторона
    const laneOffset = getLaneCenterOffset(lane);
    
    const spawnOffset = carType.length + 10;
    
    let x, y, targetX, targetY;
    
    // ВАЖНО: Устанавливаем точные координаты по центру полосы
    switch(direction) {
        case DIRECTION.TOP:
            // Строго по центру полосы для X координаты
            x = roadCenterX + laneOffset;
            y = -spawnOffset;
            targetX = roadCenterX + laneOffset;  // Точный центр полосы
            targetY = CANVAS_SIZE + spawnOffset;
            break;
        case DIRECTION.RIGHT:
            x = CANVAS_SIZE + spawnOffset;
            // Строго по центру полосы для Y координаты
            y = roadCenterY + laneOffset;
            targetX = -spawnOffset;
            targetY = roadCenterY + laneOffset;  // Точный центр полосы
            break;
        case DIRECTION.BOTTOM:
            // Строго по центру полосы для X координаты
            x = roadCenterX + laneOffset;
            y = CANVAS_SIZE + spawnOffset;
            targetX = roadCenterX + laneOffset;  // Точный центр полосы
            targetY = -spawnOffset;
            break;
        case DIRECTION.LEFT:
            x = -spawnOffset;
            // Строго по центру полосы для Y координаты
            y = roadCenterY + laneOffset;
            targetX = CANVAS_SIZE + spawnOffset;
            targetY = roadCenterY + laneOffset;  // Точный центр полосы
            break;
        default:
            return null;
    }
    
    const hasMood = Math.random() < GAME_CONSTANTS.MOOD_PROBABILITY;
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
        width: carType.width,
        length: carType.length,
        size: (carType.width + carType.length) / 2,
        roofColor: carType.roofColor,
        isEmergency: false,
        isGhost: false,
        mood: initialMood,
        moodTime: 0,
        angryDuration: 0,
        isRuleBreaker: false,
        waitTime: 0,
        isWaiting: false,
        kamikazeTime: 0,
        isKamikaze: false,
        exhaustParticles: []
    };
}

/**
 * Проверяет возможность спавна машины в направлении
 * @param {number} direction - Направление
 * @param {Array} existingCars - Существующие машины
 * @returns {boolean}
 */
export function canSpawnCar(direction, existingCars = []) {
    if (!isValidNumber(direction) || direction < 0 || direction > 3) {
        return false;
    }
    
    const availableLanes = getAvailableLanes(direction);
    const occupiedLanes = getOccupiedLanes(existingCars, direction);
    
    return occupiedLanes.size < availableLanes.length;
}


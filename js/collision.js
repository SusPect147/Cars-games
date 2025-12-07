// Оптимизированная система коллизий с spatial grid

import { DIRECTION, GAME_CONSTANTS } from './config.js';
import { isValidCar, safeDistance, getGridKey, getNeighborKeys, getLaneSide } from './utils.js';

// Spatial grid для оптимизации проверки коллизий
let spatialGrid = {};

/**
 * Обновляет spatial grid
 * @param {Array} cars - Массив машин
 */
export function updateSpatialGrid(cars) {
    spatialGrid = {};
    
    if (!Array.isArray(cars)) return;
    
    for (const car of cars) {
        if (!isValidCar(car)) continue;
        
        const key = getGridKey(car.x, car.y, GAME_CONSTANTS.SPATIAL_GRID_SIZE);
        if (!spatialGrid[key]) {
            spatialGrid[key] = [];
        }
        spatialGrid[key].push(car);
    }
}

/**
 * Проверяет, находится ли точка в перекрёстке
 * @param {number} x - X координата
 * @param {number} y - Y координата
 * @param {number} intersectionSize - Размер перекрёстка
 * @param {number} roadCenterX - Центр дороги по X
 * @param {number} roadCenterY - Центр дороги по Y
 * @returns {boolean}
 */
export function isInIntersection(x, y, intersectionSize, roadCenterX, roadCenterY) {
    const halfSize = intersectionSize / 2;
    return Math.abs(x - roadCenterX) < halfSize && Math.abs(y - roadCenterY) < halfSize;
}

/**
 * Проверяет, приближается ли машина к перекрёстку
 * @param {Object} car - Объект машины
 * @param {number} intersectionSize - Размер перекрёстка
 * @param {number} roadCenterX - Центр дороги по X
 * @param {number} roadCenterY - Центр дороги по Y
 * @returns {boolean}
 */
export function isApproachingIntersection(car, intersectionSize, roadCenterX, roadCenterY) {
    if (!isValidCar(car)) return false;
    
    const stopLineOffset = intersectionSize / 2;
    const detectionZone = GAME_CONSTANTS.INTERSECTION_DETECTION_ZONE;

    switch(car.direction) {
        case DIRECTION.TOP:
            const stopY_Top = roadCenterY - stopLineOffset;
            const distTop = stopY_Top - car.y;
            return distTop < detectionZone && distTop > 0;

        case DIRECTION.BOTTOM:
            const stopY_Bottom = roadCenterY + stopLineOffset;
            const distBottom = car.y - stopY_Bottom;
            return distBottom < detectionZone && distBottom > 0;

        case DIRECTION.LEFT:
            const stopX_Left = roadCenterX - stopLineOffset;
            const distLeft = stopX_Left - car.x;
            return distLeft < detectionZone && distLeft > 0;

        case DIRECTION.RIGHT:
            const stopX_Right = roadCenterX + stopLineOffset;
            const distRight = car.x - stopX_Right;
            return distRight < detectionZone && distRight > 0;
    }
    return false;
}

/**
 * Проверяет коллизию между двумя машинами
 * @param {Object} car1 - Первая машина
 * @param {Object} car2 - Вторая машина
 * @param {number} roadCenterX - Центр дороги по X
 * @param {number} roadCenterY - Центр дороги по Y
 * @param {number} intersectionSize - Размер перекрёстка
 * @returns {boolean}
 */
export function checkCollision(car1, car2, roadCenterX, roadCenterY, intersectionSize) {
    if (!isValidCar(car1) || !isValidCar(car2)) {
        return false;
    }
    
    // Призраки не сталкиваются друг с другом
    if (car1.isGhost && car2.isGhost) {
        return false;
    }
    
    // Призраки не сталкиваются с реальными машинами (проходят сквозь них)
    if (car1.isGhost || car2.isGhost) {
        return false;
    }
    
    // КРИТИЧЕСКАЯ ПРОВЕРКА: Машины в одном направлении и на одной полосе НИКОГДА не сталкиваются
    if (car1.direction === car2.direction) {
        // Проверяем, что машины на одной стороне дороги
        if (getLaneSide(car1.lane) === getLaneSide(car2.lane)) {
            return false;  // Одна полоса - НИКОГДА не сталкиваемся
        }
        
        // Дополнительная проверка по фактическому положению
        // Если машины очень близко по перпендикулярной оси (в пределах одной полосы), не сталкиваемся
        let perpDistance = 0;
        switch(car1.direction) {
            case DIRECTION.TOP:
            case DIRECTION.BOTTOM:
                perpDistance = Math.abs(car1.x - car2.x);
                break;
            case DIRECTION.LEFT:
            case DIRECTION.RIGHT:
                perpDistance = Math.abs(car1.y - car2.y);
                break;
        }
        
        // УВЕЛИЧЕНА зона безопасности: если машины близко по перпендикулярной оси (в пределах 15px), 
        // это означает, что они в одной полосе или очень близко - НИКОГДА не сталкиваемся
        if (perpDistance < 15) {
            return false;
        }
        
        // Если машины достаточно далеко по перпендикулярной оси (в разных полосах), не сталкиваемся
        if (perpDistance > 30) {
            return false;
        }
        
        // Дополнительная проверка: если машины в одном направлении, проверяем расстояние по оси движения
        // Если одна машина далеко впереди/сзади другой, они не могут столкнуться
        let axisDistance = 0;
        switch(car1.direction) {
            case DIRECTION.TOP:
                axisDistance = Math.abs(car1.y - car2.y);
                break;
            case DIRECTION.BOTTOM:
                axisDistance = Math.abs(car1.y - car2.y);
                break;
            case DIRECTION.LEFT:
                axisDistance = Math.abs(car1.x - car2.x);
                break;
            case DIRECTION.RIGHT:
                axisDistance = Math.abs(car1.x - car2.x);
                break;
        }
        
        // Если расстояние по оси движения больше максимального размера машины + запас,
        // они не могут столкнуться (одна слишком далеко впереди/сзади)
        const maxCarSize = Math.max(
            Math.max(car1.length || 0, car1.width || 0),
            Math.max(car2.length || 0, car2.width || 0)
        );
        if (axisDistance > maxCarSize + 15) {
            return false;
        }
    }
    
    // Машины в противоположных направлениях не сталкиваются вне перекрестка
    const isOpposite = (car1.direction === DIRECTION.TOP && car2.direction === DIRECTION.BOTTOM) ||
                       (car1.direction === DIRECTION.BOTTOM && car2.direction === DIRECTION.TOP) ||
                       (car1.direction === DIRECTION.LEFT && car2.direction === DIRECTION.RIGHT) ||
                       (car1.direction === DIRECTION.RIGHT && car2.direction === DIRECTION.LEFT);
    
    if (isOpposite) {
        const car1InIntersection = isInIntersection(car1.x, car1.y, intersectionSize, roadCenterX, roadCenterY);
        const car2InIntersection = isInIntersection(car2.x, car2.y, intersectionSize, roadCenterX, roadCenterY);
        
        if (!car1InIntersection && !car2InIntersection) {
            return false;
        }
    }
    
    // Проверка расстояния между машинами
    const distance = safeDistance(car1.x, car1.y, car2.x, car2.y);
    
    if (!isFinite(distance) || distance <= 0) {
        return false;
    }
    
    // Более точная проверка коллизии с учетом реальных размеров
    // Используем меньший размер для более точной проверки
    const car1Size = Math.max(car1.length || 0, car1.width || 0);
    const car2Size = Math.max(car2.length || 0, car2.width || 0);
    
    // Минимальное расстояние для столкновения - сумма размеров минус небольшой запас
    // УВЕЛИЧЕН запас для предотвращения ложных срабатываний
    const collisionDistance = (car1Size + car2Size) / 2 - 5;  // Запас 5px для предотвращения ложных срабатываний
    
    // Дополнительная проверка: если машины движутся в одном направлении и одна впереди другой
    // проверяем расстояние по оси движения
    if (car1.direction === car2.direction) {
        let axisDistance = 0;
        switch(car1.direction) {
            case DIRECTION.TOP:
                axisDistance = Math.abs(car1.y - car2.y);
                break;
            case DIRECTION.BOTTOM:
                axisDistance = Math.abs(car1.y - car2.y);
                break;
            case DIRECTION.LEFT:
                axisDistance = Math.abs(car1.x - car2.x);
                break;
            case DIRECTION.RIGHT:
                axisDistance = Math.abs(car1.x - car2.x);
                break;
        }
        
        // Если расстояние по оси движения больше минимального, не сталкиваемся
        // УВЕЛИЧЕН запас для большей безопасности
        const minAxisDistance = Math.max(car1Size, car2Size) + 10;  // Запас 10px
        if (axisDistance > minAxisDistance) {
            return false;
        }
    }
    
    // Дополнительная проверка: прямоугольная коллизия вместо круговой
    // Это более точно отражает форму машин
    const car1HalfLength = (car1.length || 0) / 2;
    const car1HalfWidth = (car1.width || 0) / 2;
    const car2HalfLength = (car2.length || 0) / 2;
    const car2HalfWidth = (car2.width || 0) / 2;
    
    // Проверяем перекрытие прямоугольников с запасом
    const overlapX = Math.abs(car1.x - car2.x) < (car1HalfWidth + car2HalfWidth - 3);
    const overlapY = Math.abs(car1.y - car2.y) < (car1HalfLength + car2HalfLength - 3);
    
    if (overlapX && overlapY) {
        return true;
    }
    
    return distance < collisionDistance;
}

/**
 * Находит потенциальные коллизии для машины используя spatial grid
 * @param {Object} car - Машина для проверки
 * @returns {Array} Массив машин, с которыми возможна коллизия
 */
export function findPotentialCollisions(car) {
    if (!isValidCar(car)) {
        return [];
    }
    
    const key = getGridKey(car.x, car.y, GAME_CONSTANTS.SPATIAL_GRID_SIZE);
    const neighborKeys = getNeighborKeys(key);
    const potentialCars = new Set();
    
    // Проверяем текущую ячейку и соседние
    for (const gridKey of [key, ...neighborKeys]) {
        if (spatialGrid[gridKey]) {
            for (const otherCar of spatialGrid[gridKey]) {
                if (otherCar !== car && isValidCar(otherCar)) {
                    potentialCars.add(otherCar);
                }
            }
        }
    }
    
    return Array.from(potentialCars);
}


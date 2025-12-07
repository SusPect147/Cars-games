// Утилиты для валидации и работы с данными

import { ROAD_WIDTH } from './config.js';

/**
 * Проверяет, является ли значение валидным числом
 * @param {number} value - Значение для проверки
 * @returns {boolean}
 */
export function isValidNumber(value) {
    return typeof value === 'number' && !isNaN(value) && isFinite(value);
}

/**
 * Ограничивает значение в заданном диапазоне
 * @param {number} value - Значение
 * @param {number} min - Минимум
 * @param {number} max - Максимум
 * @returns {number}
 */
export function clamp(value, min, max) {
    if (!isValidNumber(value)) return min;
    if (!isValidNumber(min) || !isValidNumber(max)) return value;
    return Math.max(min, Math.min(max, value));
}

/**
 * Проверяет, находится ли значение в диапазоне
 * @param {number} value - Значение
 * @param {number} min - Минимум
 * @param {number} max - Максимум
 * @returns {boolean}
 */
export function inRange(value, min, max) {
    if (!isValidNumber(value) || !isValidNumber(min) || !isValidNumber(max)) {
        return false;
    }
    return value >= min && value <= max;
}

/**
 * Безопасное вычисление расстояния между двумя точками
 * @param {number} x1 - X координата первой точки
 * @param {number} y1 - Y координата первой точки
 * @param {number} x2 - X координата второй точки
 * @param {number} y2 - Y координата второй точки
 * @returns {number}
 */
export function safeDistance(x1, y1, x2, y2) {
    if (!isValidNumber(x1) || !isValidNumber(y1) || 
        !isValidNumber(x2) || !isValidNumber(y2)) {
        return Infinity;
    }
    const dx = x2 - x1;
    const dy = y2 - y1;
    return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Безопасное нормализованное направление
 * @param {number} dx - Разница по X
 * @param {number} dy - Разница по Y
 * @returns {{x: number, y: number}}
 */
export function safeNormalize(dx, dy) {
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist === 0 || !isValidNumber(dist)) {
        return { x: 0, y: 0 };
    }
    return { x: dx / dist, y: dy / dist };
}

/**
 * Проверяет валидность объекта машины
 * @param {Object} car - Объект машины
 * @returns {boolean}
 */
export function isValidCar(car) {
    if (!car || typeof car !== 'object') return false;
    
    return isValidNumber(car.x) && 
           isValidNumber(car.y) && 
           isValidNumber(car.direction) &&
           isValidNumber(car.lane) &&
           car.type &&
           isValidNumber(car.speed);
}

/**
 * Проверяет валидность координат
 * @param {number} x - X координата
 * @param {number} y - Y координата
 * @returns {boolean}
 */
export function isValidCoordinates(x, y) {
    return isValidNumber(x) && isValidNumber(y);
}

/**
 * Генерирует ключ для spatial grid
 * @param {number} x - X координата
 * @param {number} y - Y координата
 * @param {number} gridSize - Размер ячейки сетки
 * @returns {string}
 */
export function getGridKey(x, y, gridSize) {
    if (!isValidNumber(x) || !isValidNumber(y) || !isValidNumber(gridSize)) {
        return '0,0';
    }
    const gridX = Math.floor(x / gridSize);
    const gridY = Math.floor(y / gridSize);
    return `${gridX},${gridY}`;
}

/**
 * Получает соседние ключи сетки для проверки коллизий
 * @param {string} key - Текущий ключ
 * @returns {string[]}
 */
export function getNeighborKeys(key) {
    const [x, y] = key.split(',').map(Number);
    return [
        `${x-1},${y-1}`, `${x},${y-1}`, `${x+1},${y-1}`,
        `${x-1},${y}`,   `${x},${y}`,   `${x+1},${y}`,
        `${x-1},${y+1}`, `${x},${y+1}`, `${x+1},${y+1}`
    ];
}

/**
 * Возвращает сторону дороги по номеру полосы
 * 0 - левая половина от разметки до края, 1 - правая
 * @param {number} lane - Номер полосы
 * @returns {number|null}
 */
export function getLaneSide(lane) {
    if (!isValidNumber(lane)) {
        return null;
    }
    // Две полосы: 0 - левая половина, 1 - правая половина
    return lane === 0 ? 0 : 1;
}

/**
 * Возвращает смещение центра полосы от разметки
 * Смещение считается от центральной разметки до середины половины дороги
 * @param {number} lane - Номер полосы
 * @returns {number}
 */
export function getLaneCenterOffset(lane) {
    const side = getLaneSide(lane);
    if (side === null) {
        return 0;
    }
    
    const halfRoadWidth = ROAD_WIDTH / 2;
    const sideSign = side === 0 ? -1 : 1; // 0 - левая, 1 - правая
    
    // Центр половины дороги: середина между разметкой и краем
    return sideSign * (halfRoadWidth / 2);
}


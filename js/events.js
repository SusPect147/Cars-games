// Система событий игры

import { EVENTS, GAME_CONSTANTS } from './config.js';
import { isValidNumber } from './utils.js';

/**
 * Имена событий для отображения
 */
const EVENT_NAMES = {
    [EVENTS.SLOW_TRAFFIC]: 'Медленное движение',
    [EVENTS.DARKNESS]: 'Темнота',
    [EVENTS.INVERSION]: 'Инверсия',
    [EVENTS.FOG]: 'Туман',
    [EVENTS.ACCELERATION]: 'Ускорение',
    [EVENTS.EMERGENCY]: 'Аварийные службы',
    [EVENTS.DOUBLE_TRAFFIC]: 'Двойной поток',
    [EVENTS.GHOST_WAVES]: 'Призрачные волны',
    [EVENTS.WHIRL]: 'Вихрь',
    [EVENTS.COLOR_BLINDNESS]: 'Дальтонизм'
};

/**
 * Обновляет систему событий
 * @param {Object} gameState - Состояние игры
 * @param {HTMLElement} warningElement - Элемент для предупреждения
 * @returns {void}
 */
export function updateEvents(gameState, warningElement) {
    if (!gameState || !warningElement) return;
    
    const now = Date.now();
    
    // Завершение текущего события
    if (gameState.currentEvent !== EVENTS.NONE) {
        if (isValidNumber(gameState.eventTime)) {
            gameState.eventTime += GAME_CONSTANTS.FRAME_TIME;
        } else {
            gameState.eventTime = GAME_CONSTANTS.FRAME_TIME;
        }
        
        if (isValidNumber(gameState.eventDuration) && 
            gameState.eventTime >= gameState.eventDuration) {
            gameState.currentEvent = EVENTS.NONE;
            gameState.eventTime = 0;
            warningElement.classList.add('hidden');
            
            // Планируем следующее событие
            const nextDelay = GAME_CONSTANTS.EVENT_DELAY_MIN + 
                            Math.random() * (GAME_CONSTANTS.EVENT_DELAY_MAX - GAME_CONSTANTS.EVENT_DELAY_MIN);
            gameState.nextEventTime = now + nextDelay;
        }
    }
    
    // Спавн нового события
    if (gameState.currentEvent === EVENTS.NONE && 
        isValidNumber(gameState.nextEventTime) && 
        now >= gameState.nextEventTime) {
        triggerRandomEvent(gameState, warningElement);
    }
}

/**
 * Запускает случайное событие
 * @param {Object} gameState - Состояние игры
 * @param {HTMLElement} warningElement - Элемент для предупреждения
 * @returns {void}
 */
export function triggerRandomEvent(gameState, warningElement) {
    if (!gameState || !warningElement) return;
    
    const eventList = Object.values(EVENTS).filter(e => e !== EVENTS.NONE && e !== EVENTS.WHIRL);
    const event = eventList[Math.floor(Math.random() * eventList.length)];
    
    gameState.currentEvent = event;
    gameState.eventTime = 0;
    gameState.eventDuration = GAME_CONSTANTS.EVENT_DURATION_MIN + 
                             Math.random() * (GAME_CONSTANTS.EVENT_DURATION_MAX - GAME_CONSTANTS.EVENT_DURATION_MIN);
    
    if (EVENT_NAMES[event]) {
        warningElement.textContent = `⚠ ${EVENT_NAMES[event]}`;
        warningElement.classList.remove('hidden');
    }
}

/**
 * Получает модификатор скорости для текущего события
 * @param {string} currentEvent - Текущее событие
 * @returns {number}
 */
export function getEventSpeedMultiplier(currentEvent) {
    if (currentEvent === EVENTS.SLOW_TRAFFIC) {
        return GAME_CONSTANTS.SLOW_TRAFFIC_SPEED_MULTIPLIER;
    }
    if (currentEvent === EVENTS.ACCELERATION) {
        return GAME_CONSTANTS.ACCELERATION_SPEED_MULTIPLIER;
    }
    return 1.0;
}

/**
 * Получает модификатор интервала спавна для текущего события
 * @param {string} currentEvent - Текущее событие
 * @param {number} baseSpawnRate - Базовый интервал спавна
 * @returns {number}
 */
export function getEventSpawnRate(currentEvent, baseSpawnRate) {
    if (!isValidNumber(baseSpawnRate)) return baseSpawnRate;
    
    if (currentEvent === EVENTS.DOUBLE_TRAFFIC) {
        return GAME_CONSTANTS.SPAWN_INTERVAL_DOUBLE_TRAFFIC;
    }
    if (currentEvent === EVENTS.ACCELERATION) {
        return baseSpawnRate * GAME_CONSTANTS.ACCELERATION_SPAWN_MULTIPLIER;
    }
    if (currentEvent === EVENTS.GHOST_WAVES) {
        // Увеличиваем частоту спавна для призрачных волн
        return baseSpawnRate * 0.6; // Спавним в 1.67 раза чаще
    }
    return baseSpawnRate;
}


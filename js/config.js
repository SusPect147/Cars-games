// Константы игры
export const CANVAS_SIZE = 960;
export const INTERSECTION_SIZE = 200;
export const ROAD_WIDTH = 100;
export const LANE_WIDTH = 25;
export const CAR_SIZE = 20;
export const HOUSE_SIZE = (CANVAS_SIZE - ROAD_WIDTH) / 2;

// Направления
export const DIRECTION = {
    TOP: 0,
    RIGHT: 1,
    BOTTOM: 2,
    LEFT: 3
};

// Состояния светофора
export const TRAFFIC_LIGHT = {
    RED: 0,
    YELLOW: 1,
    GREEN: 2
};

// Типы машин
export const CAR_TYPE = {
    NORMAL:  { speed: 1.5, color: '#6b7280', width: 20, length: 24, roofColor: '#9ca3af' },
    TAXI:    { speed: 1.6, color: '#fbbf24', width: 20, length: 24, roofColor: '#fef3c7' },
    SPORTS:  { speed: 2.3, color: '#ef4444', width: 18, length: 22, roofColor: '#f87171' },
    TRUCK:   { speed: 1.0, color: '#475569', width: 24, length: 38, roofColor: '#94a3b8' },
    VAN:     { speed: 1.2, color: '#2563eb', width: 22, length: 24, roofColor: '#93c5fd' },
    MINI:    { speed: 1.4, color: '#10b981', width: 16, length: 18, roofColor: '#6ee7b7' },
    BUS:     { speed: 0.9, color: '#8b5cf6', width: 26, length: 42, roofColor: '#c4b5fd' },
    SUV:     { speed: 1.3, color: '#9ca3af', width: 22, length: 26, roofColor: '#d1d5db' },
    PICKUP:  { speed: 1.3, color: '#a16207', width: 22, length: 30, roofColor: '#fcd34d' },
    POLICE:  { speed: 1.8, color: '#0ea5e9', width: 20, length: 24, roofColor: '#e5e7eb' }
};

// События
export const EVENTS = {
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

// Уровни настроения водителей
export const MOOD_LEVEL = {
    HAPPY: 1,
    SLEEPY: 2,
    CRYING: 3,
    ANGRY: 4
};

export const MOOD_EMOJIS = {
    [MOOD_LEVEL.HAPPY]: '😊',
    [MOOD_LEVEL.SLEEPY]: '😴',
    [MOOD_LEVEL.CRYING]: '😢',
    [MOOD_LEVEL.ANGRY]: '😠'
};

export const MOOD_NAMES = {
    [MOOD_LEVEL.HAPPY]: 'Добрый',
    [MOOD_LEVEL.SLEEPY]: 'Спящий',
    [MOOD_LEVEL.CRYING]: 'Плачущий',
    [MOOD_LEVEL.ANGRY]: 'Злой'
};

// Игровые константы
export const GAME_CONSTANTS = {
    // Вероятности и проценты
    MOOD_PROBABILITY: 0.4,
    EMERGENCY_SPAWN_CHANCE: 0.3,
    GHOST_SPAWN_CHANCE: 0.95, // Почти все машины становятся призраками во время события
    PARTICLE_SPAWN_RATE: 0.1,
    
    // Интервалы времени (мс)
    MOOD_UPDATE_INTERVAL: 5000,
    MOOD_IMPROVE_INTERVAL: 10000,
    KAMIKAZE_DELAY: 5000,
    KAMIKAZE_WARNING_START: 1000,
    KAMIKAZE_WARNING_END: 5000,
    EVENT_DURATION_MIN: 10000,
    EVENT_DURATION_MAX: 20000,
    EVENT_DELAY_MIN: 20000,
    EVENT_DELAY_MAX: 40000,
    FIRST_EVENT_DELAY: 30000,
    SCORE_UPDATE_INTERVAL: 5000,
    
    // Коэффициенты и множители
    LANE_CORRECTION_FACTOR: 0.98,  // Усилена коррекция для точного позиционирования
    KAMIKAZE_SPEED_MULTIPLIER: 3,
    PARTICLE_VELOCITY_DECAY: 0.98,
    PARTICLE_LIFE_DECAY: 0.01,
    COLLISION_PARTICLE_DECAY: 0.02,
    
    // Временные параметры
    FRAME_TIME: 16, // ~60 FPS
    WINDOW_UPDATE_INTERVAL: 2000,
    
    // Дистанции и размеры
    MIN_CAR_DISTANCE_OFFSET: 15,
    INTERSECTION_DETECTION_ZONE: 40,
    TRAFFIC_LIGHT_HIT_RADIUS: 50,
    SPAWN_ZONE_DISTANCE: 150, // Расстояние от края экрана для проверки занятости полосы
    PARTICLE_SIZE_MIN: 1,
    PARTICLE_SIZE_MAX: 2,
    COLLISION_PARTICLE_SIZE_MIN: 2,
    COLLISION_PARTICLE_SIZE_MAX: 5,
    
    // Скорости и ускорения
    INITIAL_SPEED_FACTOR: 0.6,
    INITIAL_GLOBAL_SPEED: 0.8,
    SPEED_GROWTH_PER_MINUTE: 0.1,
    SPAWN_INTERVAL_BASE: 2500,
    SPAWN_INTERVAL_DOUBLE_TRAFFIC: 1200,
    SPAWN_INTERVAL_MIN: 500,
    SPAWN_INTERVAL_MODIFIER_MAX: 1000,
    SPAWN_INTERVAL_MODIFIER_PER_MINUTE: 200,
    ACCELERATION_SPAWN_MULTIPLIER: 0.7,
    ACCELERATION_SPEED_MULTIPLIER: 1.8,
    SLOW_TRAFFIC_SPEED_MULTIPLIER: 0.5,
    
    // Время игры (секунды)
    EASY_PHASE_DURATION: 60,
    
    // Система частиц
    MAX_PARTICLES: 500,
    COLLISION_PARTICLES_COUNT: 15,
    
    // Система коллизий
    SPATIAL_GRID_SIZE: 100,
    
    // Начальные значения
    INITIAL_LIVES: 5,
    INITIAL_SCORE: 0,
    INITIAL_MULTIPLIER: 1.0,
    MULTIPLIER_DECREASE_ON_COLLISION: 0.2,
    MULTIPLIER_INCREASE_PER_INTERVAL: 0.1
};


// Система частиц с пулом объектов для оптимизации

import { GAME_CONSTANTS } from './config.js';
import { isValidNumber } from './utils.js';

// Пул частиц для переиспользования
const particlePool = [];

/**
 * Получает частицу из пула или создает новую
 * @returns {Object}
 */
function getParticle() {
    if (particlePool.length > 0) {
        return particlePool.pop();
    }
    return {
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        life: 0,
        decay: 0,
        color: '',
        size: 0
    };
}

/**
 * Возвращает частицу в пул для переиспользования
 * @param {Object} particle - Частица
 */
function recycleParticle(particle) {
    if (particlePool.length < GAME_CONSTANTS.MAX_PARTICLES) {
        // Сброс значений
        particle.x = 0;
        particle.y = 0;
        particle.vx = 0;
        particle.vy = 0;
        particle.life = 0;
        particle.decay = 0;
        particle.color = '';
        particle.size = 0;
        particlePool.push(particle);
    }
}

// Массив активных частиц
let particles = [];

/**
 * Создает частицу выхлопа
 * @param {number} x - X координата
 * @param {number} y - Y координата
 * @param {number} dx - Направление X
 * @param {number} dy - Направление Y
 * @param {number} dist - Расстояние
 * @param {number} carSize - Размер машины
 */
export function createExhaustParticle(x, y, dx, dy, dist, carSize) {
    if (!isValidNumber(x) || !isValidNumber(y) || dist === 0) {
        return;
    }
    
    if (particles.length >= GAME_CONSTANTS.MAX_PARTICLES) {
        return; // Превышен лимит частиц
    }
    
    const backX = x - (dx / dist) * (carSize / 2 + 2);
    const backY = y - (dy / dist) * (carSize / 2 + 2);
    
    const particle = getParticle();
    particle.x = backX;
    particle.y = backY;
    particle.vx = (Math.random() - 0.5) * 0.5;
    particle.vy = (Math.random() - 0.5) * 0.5;
    particle.life = 0.5;
    particle.decay = GAME_CONSTANTS.PARTICLE_LIFE_DECAY;
    particle.color = '#3a3a3a';
    particle.size = Math.random() * (GAME_CONSTANTS.PARTICLE_SIZE_MAX - GAME_CONSTANTS.PARTICLE_SIZE_MIN) + GAME_CONSTANTS.PARTICLE_SIZE_MIN;
    
    particles.push(particle);
}

/**
 * Создает частицы при столкновении
 * @param {number} x - X координата столкновения
 * @param {number} y - Y координата столкновения
 */
export function createCollisionParticles(x, y) {
    if (!isValidNumber(x) || !isValidNumber(y)) {
        return;
    }
    
    const count = Math.min(
        GAME_CONSTANTS.COLLISION_PARTICLES_COUNT,
        GAME_CONSTANTS.MAX_PARTICLES - particles.length
    );
    
    for (let i = 0; i < count; i++) {
        if (particles.length >= GAME_CONSTANTS.MAX_PARTICLES) break;
        
        const particle = getParticle();
        particle.x = x;
        particle.y = y;
        particle.vx = (Math.random() - 0.5) * 4;
        particle.vy = (Math.random() - 0.5) * 4;
        particle.life = 1.0;
        particle.decay = GAME_CONSTANTS.COLLISION_PARTICLE_DECAY;
        particle.color = Math.random() > 0.5 ? '#ff4444' : '#ffaa44';
        particle.size = Math.random() * (GAME_CONSTANTS.COLLISION_PARTICLE_SIZE_MAX - GAME_CONSTANTS.COLLISION_PARTICLE_SIZE_MIN) + GAME_CONSTANTS.COLLISION_PARTICLE_SIZE_MIN;
        
        particles.push(particle);
    }
}

/**
 * Обновляет все частицы
 */
export function updateParticles() {
    const particlesToRemove = [];
    
    for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        
        if (!isValidNumber(p.x) || !isValidNumber(p.y) || !isValidNumber(p.life)) {
            particlesToRemove.push(i);
            continue;
        }
        
        p.x += p.vx;
        p.y += p.vy;
        p.life -= p.decay;
        p.vx *= GAME_CONSTANTS.PARTICLE_VELOCITY_DECAY;
        p.vy *= GAME_CONSTANTS.PARTICLE_VELOCITY_DECAY;
        
        if (p.life <= 0) {
            particlesToRemove.push(i);
        }
    }
    
    // Удаляем частицы в обратном порядке
    for (let i = particlesToRemove.length - 1; i >= 0; i--) {
        const index = particlesToRemove[i];
        const particle = particles[index];
        recycleParticle(particle);
        particles.splice(index, 1);
    }
}

/**
 * Рисует все частицы
 * @param {CanvasRenderingContext2D} ctx - Контекст canvas
 */
export function drawParticles(ctx) {
    if (!ctx) return;
    
    for (const p of particles) {
        if (!isValidNumber(p.x) || !isValidNumber(p.y) || !isValidNumber(p.life)) {
            continue;
        }
        
        ctx.save();
        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

/**
 * Очищает все частицы
 */
export function clearParticles() {
    for (const particle of particles) {
        recycleParticle(particle);
    }
    particles = [];
}

/**
 * Получает количество активных частиц
 * @returns {number}
 */
export function getParticleCount() {
    return particles.length;
}


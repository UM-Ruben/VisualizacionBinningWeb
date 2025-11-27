/* ========================================
   Práctica 3: Binning Optimization - JavaScript
   Simulaciones Interactivas Avanzadas
   ======================================== */

// ========================================
// CONFIGURACIÓN GLOBAL
// ========================================
const CONFIG = {
    race: {
        gridRows: 6,
        gridCols: 10,
        particleSpeed: { min: 1, max: 2.5 },
        spawnRate: 0.03,
        trailLength: 8,
        maxParticles: 100
    },
    privatization: {
        gridSize: 5,
        updateInterval: 100,
        particlesPerBatch: 1,
        autoMergeThreshold: 300
    },
    colors: {
        threadA: '#1976d2',
        threadB: '#f57c00',
        collision: '#d32f2f',
        success: '#388e3c',
        grid: '#e0e0e0',
        gridDark: '#bdbdbd'
    }
};

// ========================================
// UTILIDADES
// ========================================
class Utils {
    static random(min, max) {
        return Math.random() * (max - min) + min;
    }

    static randomInt(min, max) {
        return Math.floor(Utils.random(min, max));
    }

    static lerp(start, end, t) {
        return start + (end - start) * t;
    }

    static easeOutQuad(t) {
        return t * (2 - t);
    }

    static easeInOutCubic(t) {
        return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    }

    static hexToRgba(hex, alpha) {
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }

    static formatNumber(num) {
        return num.toLocaleString('es-ES');
    }
}

// ========================================
// CLASE PARTÍCULA MEJORADA
// ========================================
class Particle {
    constructor(canvas, color, threadId) {
        this.canvas = canvas;
        this.color = color;
        this.threadId = threadId;
        this.reset();
    }

    reset() {
        const cellW = this.canvas.width / CONFIG.race.gridCols;
        this.targetCol = Utils.randomInt(0, CONFIG.race.gridCols);
        this.x = this.targetCol * cellW + cellW / 2;
        this.y = -10;
        this.vy = Utils.random(CONFIG.race.particleSpeed.min, CONFIG.race.particleSpeed.max);
        this.trail = [];
        this.alpha = 1;
        this.radius = 6;
        this.active = true;
        this.collided = false;
        this.pulsePhase = Math.random() * Math.PI * 2;
    }

    update() {
        if (!this.active) return;

        // Guardar posición para el trail
        this.trail.push({ x: this.x, y: this.y, alpha: 1 });
        if (this.trail.length > CONFIG.race.trailLength) {
            this.trail.shift();
        }

        // Actualizar posición
        this.y += this.vy;

        // Efecto de pulso
        this.pulsePhase += 0.1;
        this.currentRadius = this.radius + Math.sin(this.pulsePhase) * 1.5;

        // Desvanecer trail
        this.trail.forEach((point, i) => {
            point.alpha = (i + 1) / this.trail.length * 0.5;
        });

        return this.y > this.canvas.height;
    }

    draw(ctx) {
        if (!this.active) return;

        // Dibujar trail
        this.trail.forEach((point, i) => {
            const gradient = ctx.createRadialGradient(
                point.x, point.y, 0,
                point.x, point.y, this.radius * (i / this.trail.length)
            );
            gradient.addColorStop(0, Utils.hexToRgba(this.color, point.alpha));
            gradient.addColorStop(1, Utils.hexToRgba(this.color, 0));
            
            ctx.beginPath();
            ctx.arc(point.x, point.y, this.radius * (i / this.trail.length), 0, Math.PI * 2);
            ctx.fillStyle = gradient;
            ctx.fill();
        });

        // Dibujar partícula principal con brillo
        const gradient = ctx.createRadialGradient(
            this.x - this.currentRadius * 0.3, this.y - this.currentRadius * 0.3, 0,
            this.x, this.y, this.currentRadius * 1.5
        );
        gradient.addColorStop(0, this.color);
        gradient.addColorStop(0.5, this.color);
        gradient.addColorStop(1, Utils.hexToRgba(this.color, 0));

        ctx.beginPath();
        ctx.arc(this.x, this.y, this.currentRadius, 0, Math.PI * 2);
        ctx.fillStyle = gradient;
        ctx.fill();

        // Brillo central
        ctx.beginPath();
        ctx.arc(this.x - 2, this.y - 2, this.currentRadius * 0.3, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.fill();
    }
}

// ========================================
// SIMULACIÓN DE RACE CONDITION
// ========================================
class RaceConditionSimulation {
    constructor(canvasId, statsId) {
        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d');
        this.statsElement = document.getElementById(statsId);
        
        this.particles = [];
        this.occupiedCells = {};
        this.cellHits = {};
        this.collisions = [];
        this.errorCount = 0;
        this.successCount = 0;
        this.totalWrites = 0;
        this.isPaused = false;
        this.speed = 1;
        
        this.cellW = this.canvas.width / CONFIG.race.gridCols;
        this.cellH = this.canvas.height / CONFIG.race.gridRows;

        this.setupInteraction();
        this.animate();
    }

    setupInteraction() {
        // Tooltip para mostrar información de celda
        this.tooltip = document.createElement('div');
        this.tooltip.className = 'tooltip';
        this.canvas.parentElement.appendChild(this.tooltip);

        this.canvas.addEventListener('mousemove', (e) => {
            const rect = this.canvas.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            const col = Math.floor(x / this.cellW);
            const row = Math.floor(y / this.cellH);
            const key = `${col}-${row}`;
            const hits = this.cellHits[key] || 0;
            
            this.tooltip.textContent = `Celda [${col},${row}]: ${hits} escrituras`;
            this.tooltip.style.left = `${e.clientX - rect.left + 15}px`;
            this.tooltip.style.top = `${e.clientY - rect.top - 30}px`;
            this.tooltip.classList.add('visible');
        });

        this.canvas.addEventListener('mouseleave', () => {
            this.tooltip.classList.remove('visible');
        });

        // Click para añadir partículas manualmente (funciona también en pausa)
        this.canvas.addEventListener('click', (e) => {
            const rect = this.canvas.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const col = Math.floor(x / this.cellW);
            
            // Añadir dos partículas en la misma columna para forzar colisión
            // Representan dos hilos intentando escribir en la misma celda
            this.addParticle(CONFIG.colors.threadA, 'A', col);
            setTimeout(() => this.addParticle(CONFIG.colors.threadB, 'B', col), 100);
        });
    }

    addParticle(color, threadId, forceCol = null) {
        if (this.particles.length >= CONFIG.race.maxParticles) return;
        
        const particle = new Particle(this.canvas, color, threadId);
        if (forceCol !== null) {
            particle.targetCol = forceCol;
            particle.x = forceCol * this.cellW + this.cellW / 2;
        }
        this.particles.push(particle);
    }

    drawGrid() {
        const { ctx, cellW, cellH, canvas } = this;
        
        // Dibujar celdas con color según hits
        for (let col = 0; col < CONFIG.race.gridCols; col++) {
            for (let row = 0; row < CONFIG.race.gridRows; row++) {
                const key = `${col}-${row}`;
                const hits = this.cellHits[key] || 0;
                
                if (hits > 0) {
                    const intensity = Math.min(hits / 20, 1);
                    ctx.fillStyle = Utils.hexToRgba(CONFIG.colors.success, intensity * 0.3);
                    ctx.fillRect(col * cellW, row * cellH, cellW, cellH);
                }
            }
        }

        // Líneas de grid
        ctx.strokeStyle = CONFIG.colors.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        
        for (let i = 0; i <= CONFIG.race.gridCols; i++) {
            ctx.moveTo(i * cellW, 0);
            ctx.lineTo(i * cellW, canvas.height);
        }
        for (let i = 0; i <= CONFIG.race.gridRows; i++) {
            ctx.moveTo(0, i * cellH);
            ctx.lineTo(canvas.width, i * cellH);
        }
        ctx.stroke();

        // Etiquetas de columna
        ctx.font = '10px Arial';
        ctx.fillStyle = '#999';
        ctx.textAlign = 'center';
        for (let i = 0; i < CONFIG.race.gridCols; i++) {
            ctx.fillText(i.toString(), i * cellW + cellW / 2, 12);
        }
    }

    drawCollisions() {
        const { ctx, cellW, canvas } = this;
        
        // Actualizar y dibujar efectos de colisión
        this.collisions = this.collisions.filter(collision => {
            collision.alpha -= 0.02;
            
            if (collision.alpha > 0) {
                // Efecto de onda expansiva
                const radius = (1 - collision.alpha) * 50;
                
                ctx.beginPath();
                ctx.arc(collision.x, collision.y, radius, 0, Math.PI * 2);
                ctx.strokeStyle = Utils.hexToRgba(CONFIG.colors.collision, collision.alpha);
                ctx.lineWidth = 3;
                ctx.stroke();

                // Columna en rojo
                ctx.fillStyle = Utils.hexToRgba(CONFIG.colors.collision, collision.alpha * 0.3);
                ctx.fillRect(collision.col * cellW, 0, cellW, canvas.height);

                // Texto de error
                if (collision.alpha > 0.5) {
                    ctx.font = 'bold 14px Arial';
                    ctx.fillStyle = Utils.hexToRgba(CONFIG.colors.collision, collision.alpha);
                    ctx.textAlign = 'center';
                    ctx.fillText('¡COLISIÓN!', collision.x, collision.y - 20);
                }

                return true;
            }
            return false;
        });
    }

    updateStats() {
        const errorRate = this.totalWrites > 0 ? (this.errorCount / this.totalWrites * 100).toFixed(1) : 0;
        
        if (this.statsElement) {
            this.statsElement.innerHTML = `
                <span class="stat-item error">Colisiones: ${Utils.formatNumber(this.errorCount)}</span>
                <span class="stat-item success">Escrituras OK: ${Utils.formatNumber(this.successCount)}</span>
                <span class="stat-item">Tasa de error: ${errorRate}%</span>
            `;
        }
    }

    animate() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        this.drawGrid();
        this.drawCollisions();

        // Solo generar partículas automáticamente si NO está pausado
        if (!this.isPaused) {
            if (Math.random() < CONFIG.race.spawnRate * this.speed) {
                this.addParticle(CONFIG.colors.threadA, 'A');
            }
            if (Math.random() < CONFIG.race.spawnRate * this.speed) {
                this.addParticle(CONFIG.colors.threadB, 'B');
            }
        }

        // Frame tracking para colisiones
        const frameOccupied = {};

        // Siempre actualizar y dibujar partículas (incluso en pausa para partículas manuales)
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            const reachedBottom = p.update();
            p.draw(this.ctx);

            if (reachedBottom) {
                const targetRow = Utils.randomInt(0, CONFIG.race.gridRows);
                const cellKey = `${p.targetCol}-${targetRow}`;
                
                // Incrementar hits de la celda (simula ++outputBins[iX][iY])
                this.cellHits[cellKey] = (this.cellHits[cellKey] || 0) + 1;
                this.totalWrites++;

                // Verificar colisión: dos hilos escriben en la misma columna en el mismo ciclo
                if (frameOccupied[p.targetCol]) {
                    // COLISIÓN: Ambos hilos leyeron el mismo valor y escribieron el mismo resultado
                    // Se pierde una actualización (el problema del boletín)
                    this.errorCount++;
                    this.collisions.push({
                        x: p.x,
                        y: this.canvas.height - 30,
                        col: p.targetCol,
                        alpha: 1
                    });
                    
                    this.canvas.classList.add('collision-animation');
                    setTimeout(() => this.canvas.classList.remove('collision-animation'), 300);
                } else {
                    frameOccupied[p.targetCol] = true;
                    this.successCount++;
                }

                this.particles.splice(i, 1);
            }
        }

        this.updateStats();

        requestAnimationFrame(() => this.animate());
    }

    pause() {
        this.isPaused = true;
    }

    resume() {
        this.isPaused = false;
    }

    reset() {
        this.particles = [];
        this.collisions = [];
        this.cellHits = {};
        this.errorCount = 0;
        this.successCount = 0;
        this.totalWrites = 0;
        this.updateStats();
    }

    setSpeed(speed) {
        this.speed = speed;
    }
}

// ========================================
// SIMULACIÓN DE PRIVATIZACIÓN
// ========================================
class PrivatizationSimulation {
    constructor(canvas1Id, canvas2Id, globalId) {
        this.canvas1 = document.getElementById(canvas1Id);
        this.canvas2 = document.getElementById(canvas2Id);
        this.canvasGlobal = document.getElementById(globalId);
        
        this.ctx1 = this.canvas1.getContext('2d');
        this.ctx2 = this.canvas2.getContext('2d');
        this.ctxGlobal = this.canvasGlobal.getContext('2d');

        this.gridSize = CONFIG.privatization.gridSize;
        this.cellSize = this.canvas1.width / this.gridSize;

        this.data1 = this.createEmptyGrid();
        this.data2 = this.createEmptyGrid();
        this.globalData = this.createEmptyGrid();

        this.isRunning = true;
        this.phase = 'filling'; // 'filling' | 'merging' | 'done'
        this.mergeProgress = 0;
        this.fillCounter = 0;

        this.setupInteraction();
        this.animate();
    }

    createEmptyGrid() {
        return Array(this.gridSize).fill(null).map(() => 
            Array(this.gridSize).fill(0)
        );
    }

    setupInteraction() {
        // Click en canvas privado para añadir partículas manualmente
        [this.canvas1, this.canvas2].forEach((canvas, idx) => {
            canvas.addEventListener('click', (e) => {
                const rect = canvas.getBoundingClientRect();
                const x = e.clientX - rect.left;
                const y = e.clientY - rect.top;
                const col = Math.floor(x / this.cellSize);
                const row = Math.floor(y / this.cellSize);
                
                if (col >= 0 && col < this.gridSize && row >= 0 && row < this.gridSize) {
                    const data = idx === 0 ? this.data1 : this.data2;
                    data[row][col] += 5;
                }
            });
        });

        // Click en global para forzar merge
        this.canvasGlobal.addEventListener('click', () => {
            this.triggerMerge();
        });
    }

    drawGrid(ctx, data, color, label) {
        const { gridSize, cellSize } = this;
        const canvas = ctx.canvas;

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Dibujar celdas con intensidad según valor
        for (let row = 0; row < gridSize; row++) {
            for (let col = 0; col < gridSize; col++) {
                const value = data[row][col];
                const intensity = Math.min(value / 50, 1);
                
                if (value > 0) {
                    ctx.fillStyle = Utils.hexToRgba(color, 0.2 + intensity * 0.6);
                    ctx.fillRect(col * cellSize + 1, row * cellSize + 1, cellSize - 2, cellSize - 2);
                    
                    // Mostrar valor
                    if (value > 0) {
                        ctx.font = 'bold 11px Arial';
                        ctx.fillStyle = value > 25 ? 'white' : '#333';
                        ctx.textAlign = 'center';
                        ctx.textBaseline = 'middle';
                        ctx.fillText(
                            value.toString(),
                            col * cellSize + cellSize / 2,
                            row * cellSize + cellSize / 2
                        );
                    }
                }
            }
        }

        // Líneas de grid
        ctx.strokeStyle = '#ccc';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 0; i <= gridSize; i++) {
            ctx.moveTo(i * cellSize, 0);
            ctx.lineTo(i * cellSize, canvas.height);
            ctx.moveTo(0, i * cellSize);
            ctx.lineTo(canvas.width, i * cellSize);
        }
        ctx.stroke();

        // Total
        const total = data.flat().reduce((a, b) => a + b, 0);
        ctx.font = 'bold 12px Arial';
        ctx.fillStyle = color;
        ctx.textAlign = 'left';
        ctx.fillText(`Total: ${total}`, 5, canvas.height - 5);
    }

    drawGlobalGrid() {
        const { ctxGlobal, globalData, gridSize, cellSize } = this;
        const canvas = this.canvasGlobal;

        ctxGlobal.clearRect(0, 0, canvas.width, canvas.height);

        // Dibujar celdas con gradiente de éxito
        for (let row = 0; row < gridSize; row++) {
            for (let col = 0; col < gridSize; col++) {
                const value = globalData[row][col];
                const intensity = Math.min(value / 100, 1);
                
                if (value > 0) {
                    const gradient = ctxGlobal.createLinearGradient(
                        col * cellSize, row * cellSize,
                        col * cellSize + cellSize, row * cellSize + cellSize
                    );
                    gradient.addColorStop(0, Utils.hexToRgba(CONFIG.colors.success, 0.3 + intensity * 0.5));
                    gradient.addColorStop(1, Utils.hexToRgba(CONFIG.colors.success, 0.2 + intensity * 0.4));
                    
                    ctxGlobal.fillStyle = gradient;
                    ctxGlobal.fillRect(col * cellSize + 1, row * cellSize + 1, cellSize - 2, cellSize - 2);
                    
                    // Valor
                    ctxGlobal.font = 'bold 11px Arial';
                    ctxGlobal.fillStyle = value > 50 ? 'white' : '#333';
                    ctxGlobal.textAlign = 'center';
                    ctxGlobal.textBaseline = 'middle';
                    ctxGlobal.fillText(
                        value.toString(),
                        col * cellSize + cellSize / 2,
                        row * cellSize + cellSize / 2
                    );
                }
            }
        }

        // Grid lines
        ctxGlobal.strokeStyle = '#81c784';
        ctxGlobal.lineWidth = 1;
        ctxGlobal.beginPath();
        for (let i = 0; i <= gridSize; i++) {
            ctxGlobal.moveTo(i * cellSize, 0);
            ctxGlobal.lineTo(i * cellSize, canvas.height);
            ctxGlobal.moveTo(0, i * cellSize);
            ctxGlobal.lineTo(canvas.width, i * cellSize);
        }
        ctxGlobal.stroke();

        // Total y estado
        const total = globalData.flat().reduce((a, b) => a + b, 0);
        ctxGlobal.font = 'bold 12px Arial';
        ctxGlobal.fillStyle = CONFIG.colors.success;
        ctxGlobal.textAlign = 'left';
        ctxGlobal.fillText(`SUMA TOTAL: ${total}`, 5, canvas.height - 5);

        // Indicador de merge
        if (this.phase === 'merging') {
            ctxGlobal.fillStyle = 'rgba(56, 142, 60, 0.9)';
            ctxGlobal.fillRect(0, 0, canvas.width * this.mergeProgress, 4);
        }
    }

    addRandomParticles() {
        const addToGrid = (data) => {
            for (let i = 0; i < CONFIG.privatization.particlesPerBatch; i++) {
                const row = Utils.randomInt(0, this.gridSize);
                const col = Utils.randomInt(0, this.gridSize);
                data[row][col]++;
            }
        };

        addToGrid(this.data1);
        addToGrid(this.data2);
    }

    triggerMerge() {
        this.phase = 'merging';
        this.mergeProgress = 0;
    }

    performMerge() {
        const { gridSize, data1, data2, globalData } = this;
        
        this.mergeProgress += 0.05;
        
        if (this.mergeProgress >= 1) {
            // Completar merge
            for (let row = 0; row < gridSize; row++) {
                for (let col = 0; col < gridSize; col++) {
                    globalData[row][col] += data1[row][col] + data2[row][col];
                    data1[row][col] = 0;
                    data2[row][col] = 0;
                }
            }
            this.phase = 'filling';
            this.mergeProgress = 0;
        }
    }

    animate() {
        this.fillCounter++;

        // Solo agregar partículas automáticamente si está corriendo
        if (this.isRunning && this.phase === 'filling') {
            // Reducir frecuencia: cada 30 frames en vez de 10
            if (this.fillCounter % 30 === 0) {
                this.addRandomParticles();
            }
            
            // Auto-merge cuando se alcanza el threshold (más alto para dar tiempo)
            const total1 = this.data1.flat().reduce((a, b) => a + b, 0);
            const total2 = this.data2.flat().reduce((a, b) => a + b, 0);
            if (total1 + total2 > CONFIG.privatization.autoMergeThreshold) {
                this.triggerMerge();
            }
        } else if (this.phase === 'merging') {
            this.performMerge();
        }

        // Siempre dibujar para mostrar cambios manuales
        this.drawGrid(this.ctx1, this.data1, CONFIG.colors.threadA, 'Hilo 1');
        this.drawGrid(this.ctx2, this.data2, CONFIG.colors.threadB, 'Hilo 2');
        this.drawGlobalGrid();

        requestAnimationFrame(() => this.animate());
    }

    pause() {
        this.isRunning = false;
    }

    resume() {
        this.isRunning = true;
    }

    reset() {
        this.data1 = this.createEmptyGrid();
        this.data2 = this.createEmptyGrid();
        this.globalData = this.createEmptyGrid();
        this.phase = 'filling';
        this.mergeProgress = 0;
    }
}

// ========================================
// DIAGRAMA ANIMADO DE LOOP SPLITTING
// ========================================
class LoopSplittingDiagram {
    constructor(containerId) {
        this.container = document.getElementById(containerId);
        if (!this.container) return;
        
        this.phase = 0;
        this.particles = [];
        this.buffer = [];
        this.createElements();
        this.animate();
    }

    createElements() {
        this.container.innerHTML = `
            <svg width="100%" height="120" viewBox="0 0 700 120" style="max-width: 700px;">
                <defs>
                    <marker id="arrowhead" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto">
                        <polygon points="0 0, 10 3.5, 0 7" fill="#333" />
                    </marker>
                    <linearGradient id="simdGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" style="stop-color:#1976d2;stop-opacity:1" />
                        <stop offset="100%" style="stop-color:#42a5f5;stop-opacity:1" />
                    </linearGradient>
                    <linearGradient id="bufferGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" style="stop-color:#e0e0e0;stop-opacity:1" />
                        <stop offset="100%" style="stop-color:#bdbdbd;stop-opacity:1" />
                    </linearGradient>
                    <linearGradient id="writeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" style="stop-color:#fbc02d;stop-opacity:1" />
                        <stop offset="100%" style="stop-color:#ffee58;stop-opacity:1" />
                    </linearGradient>
                </defs>
                
                <!-- SIMD Box -->
                <rect id="simd-box" x="20" y="30" width="200" height="60" rx="8" fill="url(#simdGrad)" stroke="#1565c0" stroke-width="2"/>
                <text x="120" y="55" text-anchor="middle" fill="white" font-size="12" font-weight="bold">Cálculo SIMD</text>
                <text x="120" y="72" text-anchor="middle" fill="white" font-size="10">(8 partículas/ciclo)</text>
                
                <!-- Particles animation area -->
                <g id="simd-particles"></g>
                
                <!-- Arrow 1 -->
                <line x1="220" y1="60" x2="270" y2="60" stroke="#333" stroke-width="2" marker-end="url(#arrowhead)"/>
                <g id="arrow1-particles"></g>
                
                <!-- Buffer Box -->
                <rect id="buffer-box" x="280" y="30" width="120" height="60" rx="8" fill="url(#bufferGrad)" stroke="#9e9e9e" stroke-width="2"/>
                <text x="340" y="55" text-anchor="middle" fill="#333" font-size="12" font-weight="bold">Buffer Temp</text>
                <g id="buffer-dots"></g>
                
                <!-- Arrow 2 -->
                <line x1="400" y1="60" x2="450" y2="60" stroke="#333" stroke-width="2" marker-end="url(#arrowhead)"/>
                <g id="arrow2-particles"></g>
                
                <!-- Write Box -->
                <rect id="write-box" x="460" y="30" width="160" height="60" rx="8" fill="url(#writeGrad)" stroke="#f9a825" stroke-width="2"/>
                <text x="540" y="55" text-anchor="middle" fill="#795548" font-size="12" font-weight="bold">Escritura Serie</text>
                <text x="540" y="72" text-anchor="middle" fill="#795548" font-size="10">(1 partícula/ciclo)</text>
                
                <!-- Output dots -->
                <g id="output-dots"></g>
                
                <!-- Legend -->
                <circle cx="640" cy="40" r="5" fill="#1976d2"/>
                <text x="650" y="44" fill="#333" font-size="10">Datos</text>
                <circle cx="640" cy="60" r="5" fill="#388e3c"/>
                <text x="650" y="64" fill="#333" font-size="10">Escrito</text>
            </svg>
        `;
        
        this.simdParticles = this.container.querySelector('#simd-particles');
        this.arrow1Particles = this.container.querySelector('#arrow1-particles');
        this.bufferDots = this.container.querySelector('#buffer-dots');
        this.arrow2Particles = this.container.querySelector('#arrow2-particles');
        this.outputDots = this.container.querySelector('#output-dots');
    }

    animate() {
        // Animación más lenta: incrementar cada 2 frames
        this.frameCount = (this.frameCount || 0) + 1;
        if (this.frameCount % 2 !== 0) {
            requestAnimationFrame(() => this.animate());
            return;
        }
        
        this.phase = (this.phase + 1) % 240;
        
        // SIMD processing particles (appear in batches of 8 - representa procesamiento vectorial)
        let simdHtml = '';
        if (this.phase % 40 < 30) {
            for (let i = 0; i < 8; i++) {
                const x = 40 + i * 22;
                const alpha = Math.min((this.phase % 40) / 15, 1);
                simdHtml += `<circle cx="${x}" cy="60" r="4" fill="#64b5f6" opacity="${alpha}"/>`;
            }
        }
        this.simdParticles.innerHTML = simdHtml;
        
        // Arrow 1 animation (datos calculados van al buffer)
        const arrow1Phase = (this.phase + 15) % 40;
        if (arrow1Phase < 20) {
            const x = 225 + arrow1Phase * 2.5;
            this.arrow1Particles.innerHTML = `<circle cx="${x}" cy="60" r="4" fill="#1976d2"/>`;
        } else {
            this.arrow1Particles.innerHTML = '';
        }
        
        // Buffer dots (índices temporales calculados)
        let bufferHtml = '';
        const bufferCount = Math.floor((this.phase % 80) / 12);
        for (let i = 0; i < Math.min(bufferCount, 6); i++) {
            const x = 295 + (i % 3) * 35;
            const y = 45 + Math.floor(i / 3) * 25;
            bufferHtml += `<circle cx="${x}" cy="${y}" r="4" fill="#757575"/>`;
        }
        this.bufferDots.innerHTML = bufferHtml;
        
        // Arrow 2 animation (escritura secuencial, más lenta - uno a uno)
        const arrow2Phase = (this.phase % 60);
        if (arrow2Phase < 25 && this.phase > 40) {
            const x = 405 + arrow2Phase * 1.8;
            this.arrow2Particles.innerHTML = `<circle cx="${x}" cy="60" r="4" fill="#fbc02d"/>`;
        } else {
            this.arrow2Particles.innerHTML = '';
        }
        
        // Output dots (resultados escritos en memoria)
        let outputHtml = '';
        const outputCount = Math.floor(this.phase / 35);
        for (let i = 0; i < Math.min(outputCount, 8); i++) {
            const x = 475 + i * 17;
            outputHtml += `<circle cx="${x}" cy="75" r="4" fill="#388e3c"/>`;
        }
        this.outputDots.innerHTML = outputHtml;
        
        requestAnimationFrame(() => this.animate());
    }
}

// ========================================
// INICIALIZACIÓN
// ========================================
let raceSimulation;
let privSimulation;
let loopDiagram;

document.addEventListener('DOMContentLoaded', () => {
    // Inicializar simulación de Race Condition
    raceSimulation = new RaceConditionSimulation('canvasRace', 'raceStats');
    
    // Inicializar simulación de Privatización
    privSimulation = new PrivatizationSimulation('canvasPriv1', 'canvasPriv2', 'canvasGlobal');
    
    // Inicializar diagrama de Loop Splitting
    loopDiagram = new LoopSplittingDiagram('loopSplittingDiagram');
    
    // Configurar controles
    setupControls();
});

function setupControls() {
    // Botón pausar/reanudar Race
    const pauseRaceBtn = document.getElementById('pauseRaceBtn');
    if (pauseRaceBtn) {
        pauseRaceBtn.addEventListener('click', () => {
            if (raceSimulation.isPaused) {
                raceSimulation.resume();
                pauseRaceBtn.textContent = 'Pausar';
                pauseRaceBtn.classList.remove('btn-success');
                pauseRaceBtn.classList.add('btn-primary');
            } else {
                raceSimulation.pause();
                pauseRaceBtn.textContent = 'Reanudar';
                pauseRaceBtn.classList.remove('btn-primary');
                pauseRaceBtn.classList.add('btn-success');
            }
        });
    }
    
    // Botón reset Race
    const resetRaceBtn = document.getElementById('resetRaceBtn');
    if (resetRaceBtn) {
        resetRaceBtn.addEventListener('click', () => {
            raceSimulation.reset();
        });
    }
    
    // Slider de velocidad
    const speedSlider = document.getElementById('speedSlider');
    const speedValue = document.getElementById('speedValue');
    if (speedSlider && speedValue) {
        speedSlider.addEventListener('input', (e) => {
            const speed = parseFloat(e.target.value);
            speedValue.textContent = speed.toFixed(1) + 'x';
            raceSimulation.setSpeed(speed);
        });
    }
    
    // Botón pausar/reanudar Privatización
    const pausePrivBtn = document.getElementById('pausePrivBtn');
    if (pausePrivBtn) {
        pausePrivBtn.addEventListener('click', () => {
            if (privSimulation.isRunning) {
                privSimulation.pause();
                pausePrivBtn.textContent = 'Reanudar';
                pausePrivBtn.classList.remove('btn-primary');
                pausePrivBtn.classList.add('btn-success');
            } else {
                privSimulation.resume();
                pausePrivBtn.textContent = 'Pausar';
                pausePrivBtn.classList.remove('btn-success');
                pausePrivBtn.classList.add('btn-primary');
            }
        });
    }
    
    // Botón reset Privatización
    const resetPrivBtn = document.getElementById('resetPrivBtn');
    if (resetPrivBtn) {
        resetPrivBtn.addEventListener('click', () => {
            privSimulation.reset();
        });
    }
    
    // Botón merge manual
    const mergeBtn = document.getElementById('mergeBtn');
    if (mergeBtn) {
        mergeBtn.addEventListener('click', () => {
            privSimulation.triggerMerge();
        });
    }
}

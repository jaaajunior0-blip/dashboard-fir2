// --- FUNÇÕES GLOBAIS (DEFINIDAS UMA ÚNICA VEZ) ---
const formatTime = ms => `${String(Math.floor(ms/60000)).padStart(2,'0')}:${String(Math.floor((ms%60000)/1000)).padStart(2,'0')}.${String(ms%1000).padStart(3,'0')}`;
// Função de tempo simplificada para o Sumô (MM:SS)
const formatTimeSumo = ms => `${String(Math.floor(ms/60000)).padStart(2,'0')}:${String(Math.floor((ms%60000)/1000)).padStart(2,'0')}`;


function createMazeResultCard(team) {
    return `
        <div class="result-card" data-id="${team.id}">
            <h3>${team.name}</h3>
            <p><span>Tentativa 1:</span> <strong>${(team.maze.attempts[0].time / 1000).toFixed(3)}s | ${team.maze.attempts[0].collisions} colisões</strong></p>
            <p><span>Tentativa 2:</span> <strong>${(team.maze.attempts[1].time / 1000).toFixed(3)}s | ${team.maze.attempts[1].collisions} colisões</strong></p>
            <p><span>Tentativa 3:</span> <strong>${(team.maze.attempts[2].time / 1000).toFixed(3)}s | ${team.maze.attempts[2].collisions} colisões</strong></p>
        </div>`;
}

// Função de Exportar CSV (Global)
function exportTableToCSV(tableId, filename) {
    const table = document.getElementById(tableId);
    if (!table) return;
    
    const sumoRankingTitle = document.getElementById('sumo-ranking-title');
    const category = sumoRankingTitle ? sumoRankingTitle.textContent : 'ranking';
    
    const finalFilename = tableId.includes('sumo') ? `ranking_sumo_${category.replace(/\s/g, '_')}.csv` : filename;
    
    const headers = [];
    const firstRow = table.querySelector("tbody tr");
    if (firstRow) {
        firstRow.querySelectorAll("td").forEach(cell => {
            headers.push(cell.dataset.label);
        });
    } else { 
        if (tableId.includes('line-follower')) headers.push("Pos.", "Equipe", "Tempos Finais", "Penalidades", "Melhor Media", "Status");
        else if (tableId.includes('maze')) headers.push("Pos.", "Equipe", "Melhor Tempo", "Colisões", "Média", "Status");
        else if (tableId.includes('sumo')) headers.push("Pos.", "Equipe", "Vitórias", "Partidas");
    }

    const csv = [headers.join(',')];
    
    table.querySelectorAll("tbody tr").forEach(row => {
        const rowData = [];
        row.querySelectorAll("td").forEach(cell => {
            const statusSpan = cell.querySelector('.status');
            if (statusSpan) {
                rowData.push(statusSpan.textContent);
            } else {
                rowData.push(cell.textContent.replace(/,/g, ';').replace(/\s+/g, ' '));
            }
        });
        csv.push(rowData.join(','));
    });
    
    const link = document.createElement("a");
    link.href = "data:text/csv;charset=utf-8," + encodeURI(csv.join("\n"));
    link.download = finalFilename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}
// --- FIM FUNÇÕES GLOBAIS ---


document.addEventListener('DOMContentLoaded', () => {
    // --- Estado da Aplicação ---
    const state = {
        teams: [],
        sumoMatches: [],
        activeSumoCategory: 'lego-auto',
        currentSumoMatch: null 
    };
    const timers = {
        lineFollower: { interval: null, startTime: 0, elapsedTime: 0, savedTimeMs: 0 }, 
        maze: { interval: null, startTime: 0, elapsedTime: 0, timeWasStopped: false },
        // CORREÇÃO: Objeto do timer do Sumô completo
        sumo: { interval: null, startTime: 0, elapsedTime: 0, savedTimeMs: 0, isRunning: false }
    };

    // --- Elementos do DOM (Definições Críticas) ---
    const formAddTeam = document.getElementById('form-add-team');
    const modalitySelect = document.getElementById('modality');
    const sumoSubCategoryGroup = document.getElementById('sumo-subcategory-group');
    const tabs = document.querySelectorAll('.tab-link');
    const tabContents = document.querySelectorAll('.tab-content');
    
    // --- Funções Auxiliares de Elementos (Para evitar erros de referência) ---
    const getLFElements = () => ({
        select: document.getElementById('lf-team-select'),
        attemptRadios: document.querySelectorAll('input[name="lf-attempt"]'),
        display: document.getElementById('lf-central-timer-display'),
        startBtn: document.getElementById('lf-start-btn'),
        stopBtn: document.getElementById('lf-stop-btn'),
        finalTimeInput: document.getElementById('lf-final-time-input'), 
        penaltiesInput: document.getElementById('lf-penalties-input'),
        saveBtn: document.getElementById('lf-save-attempt-btn'),
        statusMessage: document.getElementById('lf-status-message'),
    });

    const getMazeElements = () => ({
        select: document.getElementById('maze-team-select'),
        display: document.getElementById('maze-central-timer-display'),
        startBtn: document.getElementById('maze-start-btn'),
        stopBtn: document.getElementById('maze-stop-btn'),
        attemptRadios: document.querySelectorAll('input[name="attempt"]'),
        collisionGroup: document.getElementById('maze-collision-input-group'),
        collisionInput: document.getElementById('maze-collisions-input'),
        saveBtn: document.getElementById('maze-save-btn')
    });

    const getSumoElements = () => ({
        subTabs: document.getElementById('sumo-sub-tabs'),
        startMatchBtn: document.getElementById('start-match-btn'),
        matchContainer: document.getElementById('sumo-current-match'),
        matchSetup: document.getElementById('sumo-match-setup'),
        teamASelect: document.getElementById('teamA'),
        teamBSelect: document.getElementById('teamB')
    });

    // --- Funções Principais de Lógica e Renderização ---

    function render() {
        renderManagementCards();
        renderRankings();
        renderSumoTab();
        updateMazeTeamSelector();
        updateLineFollowerTeamSelector(); 
        updateLFAttemptStatus(); 
        updateMazeControls(); 
    }
    
    function renderManagementCards() {
        const lfTeamsContainer = document.getElementById('line-follower-teams');
        if(lfTeamsContainer) {
            lfTeamsContainer.innerHTML = '<p style="color: var(--text-muted);">Utilize o controle acima para iniciar a prova e salvar os resultados.</p>';
        }
        
        const mazeResultsContainer = document.getElementById('maze-teams-results');
        if(mazeResultsContainer) {
            mazeResultsContainer.innerHTML = state.teams
                .filter(t => t.modality.trim() === 'maze') 
                .map(createMazeResultCard).join('') || '<p style="color: var(--text-muted);">Nenhuma equipe cadastrada nesta modalidade.</p>';
        }
    }

    function renderRankings() {
        const lfTbody = document.querySelector('#line-follower-ranking-table tbody');
        if(lfTbody) { 
            const lfTeams = state.teams.filter(t => t.modality.trim() === 'line-follower');
            
            lfTeams.sort((a, b) => a.lineFollower.bestAvgTime - b.lineFollower.bestAvgTime);
            
            lfTbody.innerHTML = lfTeams.map((t, i) => {
                const finalTimes = t.lineFollower.attempts
                    .map(a => a.time > 0 ? ((a.time / 1000) + (a.penalties * 10)).toFixed(3) + 's' : 'N/A');
                const penaltiesTotal = t.lineFollower.attempts.reduce((sum, a) => sum + a.penalties, 0);

                return `
                    <tr>
                        <td data-label="Pos.">${i+1}º</td>
                        <td data-label="Equipe">${t.name}</td>
                        <td data-label="Tempos Finais">${finalTimes.join(' | ')}</td>
                        <td data-label="Penalidades">${penaltiesTotal}</td>
                        <td data-label="Melhor Média">${t.lineFollower.bestAvgTime === Infinity ? 'N/A' : t.lineFollower.bestAvgTime.toFixed(3)}s</td>
                        <td data-label="Status"><span class="status status-${t.status}">${t.status}</span></td>
                    </tr>
                `;
            }).join('');
        }
        
        const mazeTbody = document.querySelector('#maze-ranking-table tbody');
        if(mazeTbody) { 
            const mazeTeams = state.teams.filter(t => t.modality.trim() === 'maze');
            mazeTeams.sort((a,b) => a.maze.bestTime - b.maze.bestTime || a.maze.bestTimeCollisions - b.maze.bestTimeCollisions || a.maze.avgTime - b.maze.avgTime);
            mazeTbody.innerHTML = mazeTeams.map((t,i) => `
                <tr>
                    <td data-label="Pos.">${i+1}º</td>
                    <td data-label="Equipe">${t.name}</td>
                    <td data-label="Melhor Tempo">${t.maze.bestTime === Infinity ? 'N/A' : t.maze.bestTime.toFixed(3)}s</td>
                    <td data-label="Colisões">${t.maze.bestTimeCollisions ?? 'N/A'}</td>
                    <td data-label="Média">${t.maze.avgTime === Infinity ? 'N/A' : t.maze.avgTime.toFixed(3)}s</td>
                    <td data-label="Status"><span class="status status-${t.status}">${t.status}</span></td>
                </tr>
            `).join('');
        }
        
        const sumoTbody = document.querySelector('#sumo-ranking-table tbody');
        if(sumoTbody) { 
            const sumoTeams = state.teams.filter(t => t.modality.trim() === 'sumo' && t.sumo.subCategory.trim() === state.activeSumoCategory.trim()); 
            sumoTeams.sort((a, b) => b.sumo.wins - a.sumo.wins || a.sumo.matchesPlayed - b.sumo.matchesPlayed);
            sumoTbody.innerHTML = sumoTeams.map((t, i) => `
                <tr>
                    <td data-label="Pos.">${i+1}º</td>
                    <td data-label="Equipe">${t.name}</td>
                    <td data-label="Vitórias">${t.sumo.wins}</td>
                    <td data-label="Partidas">${t.sumo.matchesPlayed}</td>
                </tr>
            `).join('');
        }
    }

    function renderSumoTab() {
        const sumo = getSumoElements();
        if(!sumo.subTabs) return; 
        
        const category = state.activeSumoCategory;
        const categoryName = sumo.subTabs.querySelector(`[data-category="${category}"]`)?.textContent || '';
        
        const sumoRankingTitle = document.getElementById('sumo-ranking-title');
        if(sumoRankingTitle) sumoRankingTitle.textContent = categoryName;

        const teamsInCategory = state.teams.filter(t => t.modality.trim() === 'sumo' && t.sumo.subCategory.trim() === category.trim());
        const options = teamsInCategory.map(t => `<option value="${t.id}">${t.name}</option>`).join('');
        
        if(sumo.teamASelect) sumo.teamASelect.innerHTML = options || '<option value="">Nenhuma equipe</option>';
        if(sumo.teamBSelect) sumo.teamBSelect.innerHTML = options || '<option value="">Nenhuma equipe</option>';
        
        renderRankings();
    }

    function calculateScores(team) {
        if (!team) return;

        if (team.modality.trim() === 'line-follower') {
            const validAttempts = team.lineFollower.attempts
                .map(a => ({
                    time: a.time,
                    penalties: a.penalties,
                    finalTime: (a.time / 1000) + (a.penalties * 10) 
                }))
                .filter(a => a.time > 0);
            
            validAttempts.sort((a, b) => a.finalTime - b.finalTime);

            if (validAttempts.length >= 3) {
                const bestThree = validAttempts.slice(0, 3);
                const sum = bestThree.reduce((acc, a) => acc + a.finalTime, 0);
                team.lineFollower.bestAvgTime = sum / 3;
            } else {
                team.lineFollower.bestAvgTime = Infinity;
            }
        }
        else if (team.modality.trim() === 'maze') {
            const validAttempts = team.maze.attempts.filter(a => a.time > 0);
            
            if (validAttempts.length > 0) {
                const sum = validAttempts.reduce((acc, a) => acc + a.time, 0); 
                team.maze.avgTime = (sum / validAttempts.length) / 1000; 

                let bestAttempt = validAttempts[0];
                for (let i = 1; i < validAttempts.length; i++) {
                    if (validAttempts[i].time < bestAttempt.time) {
                        bestAttempt = validAttempts[i];
                    }
                }
                
                team.maze.bestTime = bestAttempt.time / 1000;
                team.maze.bestTimeCollisions = bestAttempt.collisions;
                
            } else {
                team.maze.bestTime = Infinity;
                team.maze.bestTimeCollisions = 0;
                team.maze.avgTime = Infinity;
            }
        }
    }
    
    // CORREÇÃO: Função de resetar Sumô agora também para o cronômetro
    function resetSumoInterface() {
        const sumo = getSumoElements();
        
        // Para o cronômetro se estiver rodando
        if (timers.sumo.interval) {
            clearInterval(timers.sumo.interval);
        }
        // Reseta o estado do timer
        timers.sumo = { interval: null, startTime: 0, elapsedTime: 0, savedTimeMs: 0, isRunning: false };

        // Limpa o estado da partida atual
        state.currentSumoMatch = null;
        
        // Limpa o HTML da partida
        if (sumo.matchContainer) {
            sumo.matchContainer.innerHTML = '';
            sumo.matchContainer.classList.add('hidden');
        }
        
        // Mostra a seleção de equipes novamente
        if (sumo.matchSetup) {
            sumo.matchSetup.classList.remove('hidden');
        }
    }
    

    // --- Lógica de Controle do Seguidor de Linha (LF) ---
    // (Código do LF permanece o mesmo)
    function updateLineFollowerTeamSelector() {
        const lf = getLFElements();
        const lfTeams = state.teams.filter(t => t.modality.trim() === 'line-follower');
        const options = lfTeams.map(t => `<option value="${t.id}">${t.name}</option>`).join('');
        if(lf.select) {
            lf.select.innerHTML = options ? `<option value="">Selecione a Equipe</option>${options}` : '<option value="">Nenhuma equipe cadastrada</option>';
        }
    }

    function updateLFAttemptStatus() {
        const lf = getLFElements();
        if(!lf.select) return; 

        const teamId = lf.select.value;
        const teamSelected = !!teamId;
        const isRunning = !!timers.lineFollower.interval;
        const attemptChecked = !!document.querySelector('input[name="lf-attempt"]:checked');
        const timeWasSaved = timers.lineFollower.savedTimeMs > 0;

        const team = teamSelected ? state.teams.find(t => t.id === parseInt(teamId)) : null;

        // 1. Atualiza feedback visual nas tentativas
        lf.attemptRadios.forEach(radio => {
            const index = parseInt(radio.value);
            const time = team?.lineFollower.attempts[index]?.time || 0;
            const penalties = team?.lineFollower.attempts[index]?.penalties || 0;
            const finalTime = time > 0 ? ((time / 1000) + (penalties * 10)).toFixed(3) + 's' : 'N/A';
            
            const label = document.querySelector(`label[for="lf-att${index + 1}"]`);
            if (label) {
                label.textContent = `${index + 1}ª (${finalTime})`;
                label.classList.toggle('attempt-done', time > 0);
            }
        });
        
        // 2. Lógica de Ativação/Desativação de Botões
        if(lf.startBtn) lf.startBtn.disabled = !teamSelected || !attemptChecked || isRunning;
        if(lf.stopBtn) lf.stopBtn.disabled = !isRunning; 
        
        if(lf.saveBtn) lf.saveBtn.disabled = isRunning || !timeWasSaved || !teamSelected || !attemptChecked;
        
        // 3. Status Message
        if(lf.statusMessage) { 
            if (!teamSelected) {
                lf.statusMessage.textContent = 'Selecione a Equipe e a Tentativa.';
            } else if (isRunning) {
                lf.statusMessage.textContent = 'PROVA EM ANDAMENTO...';
            } else if (timeWasSaved) {
                 lf.statusMessage.textContent = 'TEMPO CONFIRMADO! Insira Penalidades e Salve.';
            } else {
                 lf.statusMessage.textContent = 'Pronto. Clique em INICIAR para começar a prova.';
            }
        }

        // 4. Limpa o display e inputs ao mudar de equipe ou ao iniciar
        if (teamSelected && !isRunning && !timeWasStopped) {
            if(lf.display) lf.display.textContent = '00:00.000';
            if(lf.penaltiesInput) lf.penaltiesInput.value = 0;
            if(lf.finalTimeInput) lf.finalTimeInput.value = '';
            if(lf.stopBtn) lf.stopBtn.textContent = '⏹ Parar';
        }
    }

    // --- Lógica do Desafio do Labirinto (Maze) ---
    // (Código do Maze permanece o mesmo)
    function updateMazeControls() {
        const maze = getMazeElements();
        if(!maze.select) return; // Checagem crítica

        const teamSelected = !!maze.select.value, attemptChecked = !!document.querySelector('input[name="attempt"]:checked');
        const isRunning = !!timers.maze.interval;
        const timeWasStopped = timers.maze.timeWasStopped;

        if(maze.startBtn) maze.startBtn.disabled = !teamSelected || !attemptChecked || isRunning;
        if(maze.stopBtn) maze.stopBtn.disabled = !isRunning; 
        
        if(maze.saveBtn) maze.saveBtn.disabled = isRunning || !timeWasStopped || !teamSelected || !attemptChecked;
        
        if(maze.collisionGroup) maze.collisionGroup.classList.toggle('hidden', isRunning || !timeWasStopped || !teamSelected || !attemptChecked);
    }

    function updateMazeTeamSelector() {
        const maze = getMazeElements();
        const mazeTeams = state.teams.filter(t => t.modality.trim() === 'maze'); 
        const options = mazeTeams.map(t => `<option value="${t.id}">${t.name}</option>`).join('');
        if(maze.select) maze.select.innerHTML = options ? `<option value="">Selecione uma equipe</option>${options}` : '<option value="">Nenhuma equipe cadastrada</option>';
    }
    
    // --- EVENT LISTENERS (Anexados no DOMContentLoaded) ---
    
    // LF LISTENERS
    // (Código do LF permanece o mesmo)
    if(document.getElementById('lf-team-select')) document.getElementById('lf-team-select').addEventListener('change', updateLFAttemptStatus);
    document.querySelectorAll('input[name="lf-attempt"]').forEach(radio => {
        if(radio) radio.addEventListener('change', updateLFAttemptStatus);
    });
    
    if(document.getElementById('lf-start-btn')) document.getElementById('lf-start-btn').addEventListener('click', () => {
        const lf = getLFElements();
        if (timers.lineFollower.interval) return;
        
        timers.lineFollower.elapsedTime = 0; 
        timers.lineFollower.savedTimeMs = 0;
        timers.lineFollower.startTime = Date.now();

        timers.lineFollower.interval = setInterval(() => {
            if(lf.display) {
                timers.lineFollower.elapsedTime = Date.now() - timers.lineFollower.startTime;
                lf.display.textContent = formatTime(timers.lineFollower.elapsedTime);
            }
        }, 43);
        
        if(lf.stopBtn) lf.stopBtn.textContent = '⏹ Parar';
        updateLFAttemptStatus();
    });

    if(document.getElementById('lf-stop-btn')) document.getElementById('lf-stop-btn').addEventListener('click', () => {
        const lf = getLFElements();
        if (timers.lineFollower.interval) { 
            clearInterval(timers.lineFollower.interval);
            timers.lineFollower.interval = null;
            
            timers.lineFollower.savedTimeMs = timers.lineFollower.elapsedTime; 
            
            if(lf.finalTimeInput) lf.finalTimeInput.value = (timers.lineFollower.savedTimeMs / 1000).toFixed(3);
            
        } else {
            alert("Ação de Parar é válida apenas quando a prova está em andamento.");
        }
        updateLFAttemptStatus();
    });

    if(document.getElementById('lf-save-attempt-btn')) document.getElementById('lf-save-attempt-btn').addEventListener('click', () => {
        const lf = getLFElements();
        const team = state.teams.find(t => t.id === parseInt(lf.select.value));
        const attemptRadio = document.querySelector('input[name="lf-attempt"]:checked');
        const timeToSave = timers.lineFollower.savedTimeMs;
        
        if (!team || !attemptRadio || timeToSave <= 0) {
            alert('Erro: Certifique-se de que a equipe e a tentativa estão selecionadas e o cronômetro foi parado (tempo > 0).');
            return;
        }

        const attemptIndex = parseInt(attemptRadio.value);
        const penalties = parseInt(lf.penaltiesInput.value) || 0;
        
        team.lineFollower.attempts[attemptIndex].time = timeToSave;
        team.lineFollower.attempts[attemptIndex].penalties = penalties;
        team.status = 'finished';
        calculateScores(team);
        
        timers.lineFollower.elapsedTime = 0;
        timers.lineFollower.savedTimeMs = 0;
        if(lf.display) lf.display.textContent = '00:00.000';
        if(lf.penaltiesInput) lf.penaltiesInput.value = 0;
        if(lf.finalTimeInput) lf.finalTimeInput.value = '';
        if(lf.stopBtn) lf.stopBtn.textContent = '⏹ Parar';
        
        if(attemptRadio) attemptRadio.checked = false; 

        render();
        updateLFAttemptStatus();
    });

    // MAZE LISTENERS
    // (Código do Maze permanece o mesmo)
    if(document.getElementById('maze-team-select')) document.getElementById('maze-team-select').addEventListener('change', () => {
        updateMazeControls(); 
        timers.maze.timeWasStopped = false; 
    });
    document.querySelectorAll('input[name="attempt"]').forEach(radio => {
        if(radio) radio.addEventListener('change', updateMazeControls);
    });

    if(document.getElementById('maze-start-btn')) document.getElementById('maze-start-btn').addEventListener('click', () => {
        const maze = getMazeElements();
        if (timers.maze.interval) return;
        
        timers.maze.timeWasStopped = false;
        timers.maze.startTime = Date.now() - timers.maze.elapsedTime;
        timers.maze.interval = setInterval(() => {
            if(maze.display) {
                timers.maze.elapsedTime = Date.now() - timers.maze.startTime;
                maze.display.textContent = formatTime(timers.maze.elapsedTime);
            }
        }, 43);
        if(maze.stopBtn) maze.stopBtn.textContent = '⏹ Parar';
        updateMazeControls();
    });

    if(document.getElementById('maze-stop-btn')) document.getElementById('maze-stop-btn').addEventListener('click', () => {
        const maze = getMazeElements();
        if (timers.maze.interval) { 
            clearInterval(timers.maze.interval);
            timers.maze.interval = null;
            timers.maze.timeWasStopped = true;
            if(maze.stopBtn) maze.stopBtn.textContent = '⏱️ Pausado';
        } else {
            alert("Ação de Parar é válida apenas quando a prova está em andamento.");
        }
        updateMazeControls();
    });

    if(document.getElementById('maze-save-btn')) document.getElementById('maze-save-btn').addEventListener('click', () => {
        const maze = getMazeElements();
        const team = state.teams.find(t => t.id === parseInt(maze.select.value));
        const attemptRadio = document.querySelector('input[name="attempt"]:checked');
        
        if (!team || !attemptRadio || !timers.maze.timeWasStopped) {
            alert('Erro: Certifique-se de que a equipe, a tentativa estão selecionadas e o cronômetro foi parado.');
            return;
        }

        const attemptIndex = parseInt(attemptRadio.value);
        const collisions = parseInt(maze.collisionInput.value) || 0;
        
        team.maze.attempts[attemptIndex] = { time: timers.maze.elapsedTime, collisions: collisions };
        team.status = 'finished';
        calculateScores(team); 
        
        timers.maze.elapsedTime = 0;
        timers.maze.timeWasStopped = false;
        if(maze.display) maze.display.textContent = '00:00.000';
        if(attemptRadio) attemptRadio.checked = false;
        if(maze.collisionInput) maze.collisionInput.value = '0';
        if(maze.stopBtn) maze.stopBtn.textContent = '⏹ Parar';
        
        render(); 
    });


    // --- SUMO LISTENERS ---
    const sumoElements = getSumoElements();

    // Listener para as SUB-ABAS (Lego Manual, Embarcados, etc.)
    if (sumoElements.subTabs) {
        sumoElements.subTabs.addEventListener('click', (e) => {
            const target = e.target.closest('.sub-tab-link');
            if (!target) return; 

            const newCategory = target.dataset.category;
            state.activeSumoCategory = newCategory;

            sumoElements.subTabs.querySelectorAll('.sub-tab-link').forEach(tab => {
                tab.classList.remove('active');
            });
            target.classList.add('active');

            renderSumoTab();
        });
    }

    // Listener para o botão "Criar Partida" (MODIFICADO)
    if (sumoElements.startMatchBtn) {
        sumoElements.startMatchBtn.addEventListener('click', () => {
            const teamAId = parseInt(sumoElements.teamASelect.value);
            const teamBId = parseInt(sumoElements.teamBSelect.value);

            if (!teamAId || !teamBId) {
                alert('Selecione duas equipes para iniciar a partida.');
                return;
            }
            if (teamAId === teamBId) {
                alert('As equipes A e B não podem ser a mesma.');
                return;
            }

            const teamA = state.teams.find(t => t.id === teamAId);
            const teamB = state.teams.find(t => t.id === teamBId);

            if (!teamA || !teamB) {
                alert('Erro: Equipes não encontradas.');
                return;
            }

            state.currentSumoMatch = {
                teamAId: teamA.id,
                teamBId: teamB.id,
                teamAName: teamA.name,
                teamBName: teamB.name,
                scoreA: 0,
                scoreB: 0
            };

            // Oculta a seleção e mostra a "arena"
            if (sumoElements.matchSetup) sumoElements.matchSetup.classList.add('hidden');
            if (sumoElements.matchContainer) {
                sumoElements.matchContainer.classList.remove('hidden');
                
                // CORREÇÃO: Interface com pontuação Yuko/Ippon e cronômetro
                sumoElements.matchContainer.innerHTML = `
                    <div class="match-panel team-a" data-team-id="${teamA.id}">
                        <h3>${teamA.name}</h3>
                        <div class="score" id="scoreA">0</div>
                        <button class="btn btn-yuko" data-team="A">Marcar Yuko (1 pt)</button>
                        <button class="btn btn-stop" data-team="A">Marcar Ippon (3 pts)</button>
                    </div>
                    <div class="match-separator">
                        <div class="vs">VS</div>
                        <div class="round-timer-display" id="sumo-timer-display">00:00</div>
                        <div class="timer-controls" style="margin-top: 1rem; gap: 5px;">
                            <button class="btn btn-start" id="sumo-timer-start">▶</button>
                            <button class="btn btn-stop" id="sumo-timer-stop">⏹</button>
                            <button class="btn btn-reset" id="sumo-timer-reset">Reset</button>
                        </div>
                    </div>
                    <div class="match-panel team-b" data-team-id="${teamB.id}">
                        <h3>${teamB.name}</h3>
                        <div class="score" id="scoreB">0</div>
                        <button class="btn btn-yuko" data-team="B">Marcar Yuko (1 pt)</button>
                        <button class="btn btn-stop" data-team="B">Marcar Ippon (3 pts)</button>
                    </div>
                    
                    <button id="end-match-btn" class="btn" style="width:100%; margin-top: 1rem; background: var(--success-color); color: var(--dark-bg);">
                        FINALIZAR PARTIDA E SALVAR
                    </button>
                    <button id="cancel-match-btn" class="btn" style="width:100%; margin-top: 0.5rem; background: var(--text-muted);">
                        CANCELAR PARTIDA
                    </button>
                `;
            }
        });
    }

    // Listener para a Partida de Sumô (MODIFICADO)
    if (sumoElements.matchContainer) {
        sumoElements.matchContainer.addEventListener('click', (e) => {
            const target = e.target;
            const match = state.currentSumoMatch;
            if (!match) return; // Nenhuma partida ativa

            const sumoTimerDisplay = document.getElementById('sumo-timer-display');

            // --- Lidar com clique no botão Yuko (1 pt) ---
            if (target.classList.contains('btn-yuko')) {
                const team = target.dataset.team; // "A" ou "B"
                if (team === 'A') {
                    match.scoreA += 1;
                    document.getElementById('scoreA').textContent = match.scoreA;
                } else if (team === 'B') {
                    match.scoreB += 1;
                    document.getElementById('scoreB').textContent = match.scoreB;
                }
            }
            
            // --- Lidar com clique no botão Ippon (3 pts) ---
            if (target.classList.contains('btn-stop') && target.dataset.team) {
                const team = target.dataset.team; // "A" ou "B"
                if (team === 'A') {
                    match.scoreA += 3;
                    document.getElementById('scoreA').textContent = match.scoreA;
                } else if (team === 'B') {
                    match.scoreB += 3;
                    document.getElementById('scoreB').textContent = match.scoreB;
                }
            }

            // --- Lidar com clique no botão CANCELAR ---
            if (target.id === 'cancel-match-btn') {
                if (confirm('Tem certeza que deseja cancelar esta partida? Os resultados não serão salvos.')) {
                    resetSumoInterface();
                }
            }

            // --- Lidar com clique no botão FINALIZAR E SALVAR ---
            if (target.id === 'end-match-btn') {
                const { teamAId, teamBId, scoreA, scoreB } = match;

                if (scoreA === scoreB) {
                    alert('A partida está empatada. Adicione o ponto da vitória ou cancele a partida.');
                    return;
                }

                const teamA = state.teams.find(t => t.id === teamAId);
                const teamB = state.teams.find(t => t.id === teamBId);

                if (!teamA || !teamB) {
                    alert('Erro fatal: equipes da partida não encontradas. Cancelando.');
                    resetSumoInterface();
                    return;
                }
                
                if (scoreA > scoreB) {
                    teamA.sumo.wins++;
                    alert(`${teamA.name} venceu a partida!`);
                } else {
                    teamB.sumo.wins++;
                    alert(`${teamB.name} venceu a partida!`);
                }

                teamA.sumo.matchesPlayed++;
                teamB.sumo.matchesPlayed++;
                resetSumoInterface();
                render(); 
            }
            
            // --- CONTROLES DO CRONÔMETRO DO SUMÔ ---
            
            // INICIAR
            if (target.id === 'sumo-timer-start') {
                if (timers.sumo.isRunning) return;
                
                timers.sumo.isRunning = true;
                // Começa de onde parou (ou do zero se savedTimeMs = 0)
                timers.sumo.startTime = Date.now() - timers.sumo.savedTimeMs; 
                
                timers.sumo.interval = setInterval(() => {
                    timers.sumo.elapsedTime = Date.now() - timers.sumo.startTime;
                    if (sumoTimerDisplay) {
                        sumoTimerDisplay.textContent = formatTimeSumo(timers.sumo.elapsedTime);
                    }
                }, 100); // Atualiza 10x por segundo
            }
            
            // PARAR
            if (target.id === 'sumo-timer-stop') {
                if (!timers.sumo.isRunning) return;
                
                timers.sumo.isRunning = false;
                clearInterval(timers.sumo.interval);
                timers.sumo.interval = null;
                // Salva o tempo decorrido para poder retomar
                timers.sumo.savedTimeMs = timers.sumo.elapsedTime;
            }
            
            // RESETAR
            if (target.id === 'sumo-timer-reset') {
                 if (timers.sumo.isRunning) {
                     clearInterval(timers.sumo.interval);
                     timers.sumo.interval = null;
                 }
                 timers.sumo.isRunning = false;
                 timers.sumo.elapsedTime = 0;
                 timers.sumo.savedTimeMs = 0;
                 if (sumoTimerDisplay) {
                     sumoTimerDisplay.textContent = '00:00';
                 }
            }
        });
    }


    // LÓGICA DE CADASTRO E NAVEGAÇÃO
    if(modalitySelect) modalitySelect.addEventListener('change', () => {
        if(sumoSubCategoryGroup) sumoSubCategoryGroup.classList.toggle('hidden', modalitySelect.value !== 'sumo')
    });
    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            tabs.forEach(item => item.classList.remove('active'));
            tab.classList.add('active');
            tabContents.forEach(content => content.classList.remove('active'));
            document.getElementById(tab.dataset.tab).classList.add('active');
        });
    });

    if(formAddTeam) formAddTeam.addEventListener('submit', (e) => {
        e.preventDefault();
        
        const teamName = document.getElementById('team-name').value.trim();
        const modalityValue = modalitySelect.value.trim();
        
        if (!teamName || !modalityValue) { 
             alert("Erro: O nome da equipe e a modalidade devem ser preenchidos.");
             return;
        }

        const newTeam = {
            id: Date.now(),
            name: teamName,
            modality: modalityValue, 
            status: 'waiting',
            
            lineFollower: { 
                attempts: Array(5).fill(null).map(() => ({ time: 0, penalties: 0 })), 
                bestAvgTime: Infinity,
            },
            maze: { attempts: [{ time: 0, collisions: 0 }, { time: 0, collisions: 0 }, { time: 0, collisions: 0 }], bestTime: Infinity, bestTimeCollisions: 0, avgTime: Infinity },
            sumo: { wins: 0, matchesPlayed: 0, subCategory: '' }
        };

        if (newTeam.modality === 'sumo') {
            const sumoSubcategorySelect = document.getElementById('sumo-subcategory');
            if(sumoSubcategorySelect) {
                newTeam.sumo.subCategory = sumoSubcategorySelect.value.trim();
            }
        }
        
        state.teams.push(newTeam);
        document.getElementById('team-name').value = '';
        
        if(sumoSubCategoryGroup) sumoSubCategoryGroup.classList.toggle('hidden', modalitySelect.value !== 'sumo');
        
        render(); 
    });
});
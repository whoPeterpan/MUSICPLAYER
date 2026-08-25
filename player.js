const fs = require("fs");
const { spawn, spawnSync } = require('node:child_process');
const readline = require("readline");

const path = "./songs";

function getDuration(filePath) {
    try {
        const result = spawnSync('afinfo', [filePath], { encoding: 'utf-8' });
        if (result.stdout) {
            const match = result.stdout.match(/duration:\s+([\d\.]+)\s+sec/);
            if (match && match[1]) {
                const totalSeconds = Math.round(parseFloat(match[1]));
                const minutes = Math.floor(totalSeconds / 60);
                const seconds = (totalSeconds % 60).toString().padStart(2, '0');
                return { formatted: `${minutes}:${seconds}`, rawSeconds: totalSeconds };
            }
        }
    } catch (err) {}
    return { formatted: "--:--", rawSeconds: 0 };
}

console.clear();
console.log("⏳ Loading songs and calculating durations...\n");

const rawFiles = fs.readdirSync(path).filter((el => el.endsWith(".mp3")));
const songs = rawFiles.map(fileName => {
    return {
        fileName: fileName,
        name: fileName.split('.')[0],
        duration: getDuration(`${path}/${fileName}`)
    };
});

let selectedIndex = 0;
let isFirstRender = true;
let appState = 'MENU';
let audioProcess = null;
let progressInterval = null;
let elapsedTime = 0;

readline.emitKeypressEvents(process.stdin);
if (process.stdin.isTTY) {
    process.stdin.setRawMode(true);
}
process.stdin.setEncoding('utf-8');

function stopPlayback() {
    if (progressInterval) {
        clearInterval(progressInterval);
        progressInterval = null;
    }
    if (audioProcess) {
        audioProcess.removeAllListeners('close'); 
        audioProcess.kill();
        audioProcess = null;
    }
}

function renderMenuHeaders() {
    console.clear();
    console.log(`🎶 Welcome to the Songs App 🎶\n`);
    console.log(`Use UP/DOWN arrows to navigate, ENTER to play, or CTRL+C to exit.\n`);
}

function renderList() {
    if (!isFirstRender) {
        readline.moveCursor(process.stdout, 0, -songs.length);
    }

    songs.forEach((song, index) => {
        readline.clearLine(process.stdout, 0);
        readline.cursorTo(process.stdout, 0);
        
        if (index === selectedIndex) {
            console.log(`  > 🎵 ${index + 1}: ${song.name} (${song.duration.formatted})`);
        } else {
            console.log(`       ${index + 1}: ${song.name} (${song.duration.formatted})`);
        }
    });
    
    isFirstRender = false;
}

renderMenuHeaders();
renderList();

function renderProgressBar() {
    const totalSeconds = songs[selectedIndex].duration.rawSeconds;
    const barLength = 30; 
    
    let percent = totalSeconds === 0 ? 0 : (elapsedTime / totalSeconds);
    if (percent > 1) percent = 1; 
    
    const filledLength = Math.round(barLength * percent);
    const bar = '█'.repeat(filledLength) + '░'.repeat(barLength - filledLength);
    const percentStr = Math.round(percent * 100).toString().padStart(3, ' ');
    
    const curMin = Math.floor(elapsedTime / 60);
    const curSec = (elapsedTime % 60).toString().padStart(2, '0');
    
    const statusIcon = appState === 'PAUSED' ? '⏸️ ' : '▶️ ';
    const statusText = appState === 'PAUSED' ? 'Paused ' : 'Playing';
    
    readline.cursorTo(process.stdout, 0);
    readline.clearLine(process.stdout, 0);
    process.stdout.write(`${statusIcon} Status: ${statusText} | ${curMin}:${curSec} [${bar}] ${percentStr}%`);
}

process.stdin.on("keypress", (str, key) => {
    if (key.ctrl && key.name === "c") {
        stopPlayback(); 
        console.log('\n\n👋 Goodbye!');
        process.exit(0);
    }

    if (appState === 'MENU') {
        if (key.name === "up") {
            selectedIndex = selectedIndex > 0 ? selectedIndex - 1 : songs.length - 1;
            renderList();
        } else if (key.name === "down") {
            selectedIndex = selectedIndex < songs.length - 1 ? selectedIndex + 1 : 0;
            renderList();
        } else if (key.name === "return") {
            appState = 'PLAYING';
            player(selectedIndex);
        }
    } 
    else if (appState === 'PLAYING' || appState === 'PAUSED') {
        if (key.name === "space") {
            if (appState === 'PLAYING') {
                audioProcess.kill('SIGSTOP');
                appState = 'PAUSED';
                renderProgressBar();
            } else {
                audioProcess.kill('SIGCONT');
                appState = 'PLAYING';
                renderProgressBar();
            }
        } 
        else if (key.name === "right") {
            appState = 'PLAYING';
            selectedIndex = selectedIndex < songs.length - 1 ? selectedIndex + 1 : 0;
            player(selectedIndex);
        } 
        else if (key.name === "left") {
            appState = 'PLAYING';
            selectedIndex = selectedIndex > 0 ? selectedIndex - 1 : songs.length - 1;
            player(selectedIndex);
        } 

        else if (key.name === "m") {
            stopPlayback();
            appState = 'MENU';
            isFirstRender = true;
            renderMenuHeaders();
            renderList();
        }
    }
});

function player(index) {
    stopPlayback(); 
    
    elapsedTime = 0; 
    
    console.clear();
    console.log(`🎶 Now Playing: ${songs[index].name} (${songs[index].duration.formatted})`);
    console.log(`\nControls: [SPACE] Pause | [LEFT/RIGHT] Prev/Next | [M] Menu | [CTRL+C] Quit\n`);
    
    audioProcess = spawn('afplay', [`./songs/${songs[index].fileName}`]);
    renderProgressBar();
    
    progressInterval = setInterval(() => {
        if (appState === 'PLAYING') {
            elapsedTime++;
            renderProgressBar();
        }
    }, 1000); 
    
    audioProcess.on('close', () => {
        selectedIndex = selectedIndex < songs.length - 1 ? selectedIndex + 1 : 0;
        player(selectedIndex);
    });
}
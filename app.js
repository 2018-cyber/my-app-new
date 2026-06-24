// НАСТРОЙКА БАЗЫ ДАННЫХ В ПАМЯТИ ТЕЛЕФОНА
let db;
const request = indexedDB.open("MobileMusicDB", 1);

request.onupgradeneeded = function(e) {
    db = e.target.result;
    if (!db.objectStoreNames.contains("musicData")) {
        db.createObjectStore("musicData", { 
            keyPath: "id", 
            autoIncrement: true 
        });
    }
};

request.onsuccess = function(e) {
    db = e.target.result;
    loadAllMusicFromDB();
};

let musicData = {};
let screenHistory = ['home'];
let originalPlaylist = [];
let currentPlaylist = [];
let currentTrackIndex = 0;
let isShuffle = false;
let repeatMode = 0;
let favoriteTracks = [];

// НАВИГАЦИЯ МЕЖДУ ЭКРАНАМИ
function showScreen(screenId) {
    document.querySelectorAll('.screen')
        .forEach(s => s.classList.add('hidden'));
    document.getElementById(`screen-${screenId}`)
        .classList.remove('hidden');
}

function navigateTo(screenId) {
    screenHistory.push(screenId);
    showScreen(screenId);
}

function goBack() {
    if (screenHistory.length > 1) {
        screenHistory.pop();
        showScreen(screenHistory[screenHistory.length - 1]);
    }
}

// ЗАГРУЗКА ИЗ ПАМЯТИ ANDROID
function loadAllMusicFromDB() {
    const transaction = db.transaction(["musicData"], "readonly");
    const store = transaction.objectStore("musicData");
    const getAll = store.getAll();

    getAll.onsuccess = function() {
        musicData = {};
        getAll.result.forEach(item => {
            if (!musicData[item.artist]) {
                musicData[item.artist] = { albums: {} };
            }
            musicData[item.artist].albums[item.album] = {
                cover: item.cover ? URL.createObjectURL(item.cover) : "",
                tracks: item.tracks.map(t => ({
                    title: t.title,
                    file: URL.createObjectURL(t.blob)
                }))
            };
        });
        renderHome();
    };
}

// СЕТКА ИСПОЛНИТЕЛЕЙ НА ГЛАВНОЙ
function renderHome() {
    const list = document.getElementById('artists-list');
    list.innerHTML = '';
    
    if (Object.keys(musicData).length === 0) {
        list.innerHTML = `
            <p style="color:var(--text-muted); padding:15px;">
                Музыки пока нет. Перейдите в раздел "Добавить"!
            </p>`;
        return;
    }
    
    for (let artistName in musicData) {
        list.innerHTML += `
            <div class="card" onclick="openArtist('${artistName}')">
                <div class="placeholder-img">👨‍🎤</div>
                <h3>${artistName}</h3>
                <p>Исполнитель</p>
            </div>
        `;
    }
}

function openArtist(name) {
    document.getElementById('artist-name').innerText = name;
    const albumsList = document.getElementById('artist-albums');
    albumsList.innerHTML = '';
    
    const albums = musicData[name].albums;
    for (let albumName in albums) {
        albumsList.innerHTML += `
            <div class="card" onclick="openAlbum('${name}', '${albumName}')">
                <img src="${albums[albumName].cover}" onerror="this.style.display='none'">
                <h3>${albumName}</h3>
                <p>${name}</p>
            </div>
        `;
    }
    navigateTo('artist');
}

function openAlbum(artistName, albumName) {
    const album = musicData[artistName].albums[albumName];
    document.getElementById('album-title-view').innerText = albumName;
    document.getElementById('album-artist-view').innerText = artistName;
    document.getElementById('album-cover-view').src = album.cover;

    const tracksList = document.getElementById('album-tracks');
    tracksList.innerHTML = '';

    album.tracks.forEach((track, index) => {
        const isLiked = favoriteTracks.some(f => f.title === track.title);
        tracksList.innerHTML += `
            <div class="track-row">
                <div class="track-left-side" 
                     onclick="playSelectedTrack('${artistName}', '${albumName}', ${index})">
                    <span>${index + 1}. ${track.title}</span>
                </div>
                <button class="row-like-btn" 
                        onclick="toggleLikeTrack('${track.file}', '${track.title}', '${artistName}', '${album.cover}')">
                    ${isLiked ? '❤️' : '🤍'}
                </button>
            </div>
        `;
    });
    navigateTo('album');
}

// СОХРАНЕНИЕ ТРЕКОВ ЧЕРЕЗ ФОРМУ
function handleFormUpload() {
    const artist = document.getElementById('form-artist').value.trim();
    const album = document.getElementById('form-album').value.trim();
    const coverFiles = document.getElementById('form-cover').files;
    const trackFiles = document.getElementById('form-tracks').files;

    if (!artist || !album || trackFiles.length === 0) {
        alert("Заполните поля и выберите mp3 файлы!");
        return;
    }

    const btn = document.getElementById('upload-submit-btn');
    btn.innerText = "⏳ Сохранение...";
    btn.disabled = true;

    const coverBlob = coverFiles.length > 0 ? coverFiles[0] : null;
    const tracksArray = Array.from(trackFiles).map(file => ({
        title: file.name.replace('.mp3', ''),
        blob: file
    }));

    const transaction = db.transaction(["musicData"], "readwrite");
    const store = transaction.objectStore("musicData");
    
    store.add({ artist, album, cover: coverBlob, tracks: tracksArray });

    transaction.oncomplete = function() {
        alert("Успешно сохранено в память телефона!");
        btn.innerText = "🚀 Сохранить в телефон";
        btn.disabled = false;
        
        document.getElementById('form-artist').value = '';
        document.getElementById('form-album').value = '';
        document.getElementById('form-cover').value = '';
        document.getElementById('form-tracks').value = '';
        
        loadAllMusicFromDB();
        showScreen('home');
    };
}

// ЛОГИКА АУДИО-ПЛЕЕРА
const audio = document.getElementById('audio-player');
const playBtn = document.getElementById('play-btn');

function playSelectedTrack(artist, album, index) {
    const albumObj = musicData[artist].albums[album];
    originalPlaylist = albumObj.tracks.map(t => ({
        ...t, 
        cover: albumObj.cover, 
        artist: artist
    }));
    
    if (isShuffle) {
        let shuffled = [...originalPlaylist];
        let chosenTrack = shuffled.splice(index, 1);
        shuffleArray(shuffled);
        currentPlaylist = [chosenTrack[0], ...shuffled];
        currentTrackIndex = 0;
    } else {
        currentPlaylist = [...originalPlaylist];
        currentTrackIndex = index;
    }
    loadTrack(currentPlaylist[currentTrackIndex]);
}

function loadTrack(track) {
    if (!track) return;
    audio.src = track.file;
    document.getElementById('current-title').innerText = track.title;
    document.getElementById('current-artist').innerText = track.artist;
    document.getElementById('current-cover').src = track.cover;
    audio.play();
    playBtn.innerText = '⏸';
    updateLikeButtonUI();
}

function togglePlay() {
    if (!audio.src) return;
    if (audio.paused) { 
        audio.play(); 
        playBtn.innerText = '⏸'; 
    } else { 
        audio.pause(); 
        playBtn.innerText = '▶'; 
    }
}

function nextTrack() {
    if (repeatMode === 2) { 
        audio.currentTime = 0; 
        audio.play(); 
        return; 
    }
    if (currentTrackIndex < currentPlaylist.length - 1) {
        currentTrackIndex++;
        loadTrack(currentPlaylist[currentTrackIndex]);
    } else if (repeatMode === 1) {
        currentTrackIndex = 0;
        loadTrack(currentPlaylist[currentTrackIndex]);
    }
}

function prevTrack() {
    if (currentTrackIndex > 0) {
        currentTrackIndex--;
        loadTrack(currentPlaylist[currentTrackIndex]);
    } else if (repeatMode === 1) {
        currentTrackIndex = currentPlaylist.length - 1;
        loadTrack(currentPlaylist[currentTrackIndex]);
    }
}

audio.addEventListener('ended', () => { nextTrack(); });

function toggleShuffle() {
    isShuffle = !isShuffle;
    document.getElementById('shuffle-btn')
        .classList.toggle('active', isShuffle);
}

function toggleRepeat() {
    repeatMode = (repeatMode + 1) % 3;
    const btn = document.getElementById('repeat-btn');
    if (repeatMode === 0) {
        btn.innerText = '🔁';
        btn.classList.remove('active');
    } else if (repeatMode === 1) {
        btn.innerText = '🔁';
        btn.classList.add('active');
    } else if (repeatMode === 2) {
        btn.innerText = '🔂';
        btn.classList.add('active');
    }
}

// ПЛЕЙЛИСТ ЛЮБИМЫХ ТРЕКОВ
function openFavorites() {
    const tracksList = document.getElementById('favorites-tracks');
    if (favoriteTracks.length === 0) {
        tracksList.innerHTML = `
            <p style="color:var(--text-muted);padding:15px;">
                Любимых треков пока нет
            </p>`;
    } else {
        tracksList.innerHTML = '';
    }
    
    favoriteTracks.forEach((track, index) => {
        tracksList.innerHTML += `
            <div class="track-row" 
                 onclick="loadTrack({file:'${track.file}', title:'${track.title}', artist:'${track.artist}', cover:'${track.cover}'})">
                <span>${index + 1}. ${track.title} — ${track.artist}</span>
            </div>
        `;
    });
    navigateTo('favorites');
}

function toggleLikeTrack(file, title, artist, cover) {
    const idx = favoriteTracks.findIndex(f => f.title === title);
    if (idx === -1) {
        favoriteTracks.push({ file, title, artist, cover });
    } else {
        favoriteTracks.splice(idx, 1);
    }
    updateLikeButtonUI();
}

function toggleLikeCurrent() {
    const track = currentPlaylist[currentTrackIndex];
    if (track) {
        toggleLikeTrack(track.file, track.title, track.artist, track.cover);
    }
}

function updateLikeButtonUI() {
    const track = currentPlaylist[currentTrackIndex];
    const hasLike = track && favoriteTracks.some(f => f.title === track.title);
        document.getElementById('like-btn').innerText = hasLike ? '❤️' : '🤍';
}

function shuffleArray(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
}

// ОБНОВЛЕНИЕ ТАЙМЕРА И ПОЛЗУНКА ПЕРЕМОТКИ
audio.addEventListener('timeupdate', () => {
    if (audio.duration) {
        const progress = (audio.currentTime / audio.duration) * 100;
        document.getElementById('progress-bar').value = progress;
        
        const curMin = Math.floor(audio.currentTime / 60);
        const curSec = String(Math.floor(audio.currentTime % 60)).padStart(2, '0');
        document.getElementById('time-current').innerText = `${curMin}:${curSec}`;
        
        const durMin = Math.floor(audio.duration / 60);
        const durSec = String(Math.floor(audio.duration % 60)).padStart(2, '0');
        document.getElementById('time-total').innerText = `${durMin}:${durSec}`;
    }
});

document.getElementById('progress-bar').addEventListener('input', () => { 
    const targetTime = (document.getElementById('progress-bar').value / 100) * audio.duration;
    audio.currentTime = targetTime; 
});
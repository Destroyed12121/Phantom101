(function () {
    'use strict';

    // Runs at render time, after deferred utils.js; renders blank rather than unescaped if it never loaded.
    const escPlaylist = (value) => window.PhantomUtils?.escapeHtml?.(value) ?? '';

    function renderPlaylistSong(song, action) {
        const safe = {
            track: escPlaylist(song.trackName || song.title || ''),
            artist: escPlaylist(song.artistName || song.artist || ''),
            art: escPlaylist(song.artworkUrl100 || song.artwork || '')
        };
        const click = String(action || '').replace(/"/g, '&quot;');
        return `<div class="playlist-song" data-song-click="${click}">` +
            `<img src="${safe.art}" onerror="this.style.display='none'" alt="">` +
            `<div class="playlist-song-info">` +
            `<div class="playlist-song-title">${safe.track}</div>` +
            `<div class="playlist-song-artist">${safe.artist}</div>` +
            `</div></div>`;
    }

    window.SongRow = { render: renderPlaylistSong };
})();

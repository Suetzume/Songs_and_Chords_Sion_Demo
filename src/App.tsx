import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { AuthGate } from './AuthGate';
import {
  buildChordLyricSegments,
  detectSectionKind,
  extractChordsOnlyContent,
  extractLyricsOnlyContent,
  getCapoSuggestions,
  isChordLine,
  isSectionHeader,
  KEY_OPTIONS,
  normalizeKeyToken,
  parseKeyFromText,
  SectionKind,
  transposeContent
} from './lib/chords';
import { SEED_SONGS, Song } from './lib/seedSongs';
import { isSupabaseConfigured, supabase } from './lib/supabase';

interface Workspace {
  id: string;
  name: string;
  kind: 'personal' | 'group';
  owner_id: string;
  invite_code: string | null;
}

type Tab = 'library' | 'viewer' | 'setlist';
type DisplayMode = 'both' | 'lyrics' | 'chords';
type SortMode = 'newest' | 'title' | 'key' | 'telegram';

interface SetlistFolder {
  id: string;
  title: string;
  event_date: string | null;
  songIds: string[];
}

interface SectionBlock {
  header: string | null;
  kind: SectionKind;
  lines: string[];
}

function splitIntoSections(content: string): SectionBlock[] {
  const rawLines = content.split(/\r?\n/);
  const blocks: SectionBlock[] = [];
  let current: SectionBlock = { header: null, kind: 'other', lines: [] };

  for (const line of rawLines) {
    const trimmed = line.trim();
    if (!trimmed) {
      if (current.lines.length > 0) {
        blocks.push(current);
        current = { header: null, kind: 'other', lines: [] };
      }
      continue;
    }
    if (isSectionHeader(trimmed)) {
      if (current.header || current.lines.length > 0) {
        blocks.push(current);
      }
      current = { header: trimmed.replace(/:$/, ''), kind: detectSectionKind(trimmed), lines: [] };
    } else {
      current.lines.push(line);
    }
  }
  if (current.header || current.lines.length > 0) blocks.push(current);
  return blocks;
}

const STORAGE_SONGS_KEY = 'sion_songs_v01';
const STORAGE_SETLIST_KEY = 'sion_setlist_ids_v01';
const STORAGE_FOLDERS_KEY = 'sion_folders_v06';
const STORAGE_THEME_KEY = 'sion_theme_v01';

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured);
  const [isRecoveryMode, setIsRecoveryMode] = useState(false);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [pendingJoinCode, setPendingJoinCode] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('join');
  });

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem(STORAGE_THEME_KEY);
    return saved === 'light' ? 'light' : 'dark';
  });
  const [tab, setTab] = useState<Tab>('library');
  const [songs, setSongs] = useState<Song[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_SONGS_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return SEED_SONGS;
  });
  const [activeSongId, setActiveSongId] = useState<string>(songs[0]?.id || 'seed-1');
  const [setlistIds, setSetlistIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_SETLIST_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return songs.slice(0, 6).map((s) => s.id);
  });

  // Search, sort & filter
  const [search, setSearch] = useState('');
  const [keyFilter, setKeyFilter] = useState<string>('ALL');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const searchRef = useRef<HTMLInputElement>(null);

  // Folders / Planned Performances (backed by Supabase setlists + setlist_items)
  const [folders, setFolders] = useState<SetlistFolder[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_FOLDERS_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return [];
  });
  const [activeFolderId, setActiveFolderId] = useState<string>('ALL');
  const [folderShowAll, setFolderShowAll] = useState(false);
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFolderTitle, setNewFolderTitle] = useState('');
  const [newFolderDate, setNewFolderDate] = useState(() => new Date().toISOString().slice(0, 10));

  // Viewer mode
  const [displayMode, setDisplayMode] = useState<DisplayMode>('both');

  // Setlist / A4 controls
  const [printMode, setPrintMode] = useState<DisplayMode>('chords');
  const [printCols, setPrintCols] = useState<1 | 2>(2);
  const [printColored, setPrintColored] = useState(true);
  const [printSmartPack, setPrintSmartPack] = useState(true);
  const [printFontPt, setPrintFontPt] = useState(9);
  const [a4Pages, setA4Pages] = useState<Song[][][]>([]);
  const measureRef = useRef<HTMLDivElement>(null);

  // Import by Link + Target Key
  const [showAdd, setShowAdd] = useState(false);
  const [linkInput, setLinkInput] = useState('');
  const [importTargetKey, setImportTargetKey] = useState<string>('');
  const [importBusy, setImportBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Manual form
  const [manualTitle, setManualTitle] = useState('');
  const [manualArtist, setManualArtist] = useState('');
  const [manualKey, setManualKey] = useState('C');
  const [manualContent, setManualContent] = useState('');
  const [manualTemp, setManualTemp] = useState(false);

  // Edit song state
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editArtist, setEditArtist] = useState('');
  const [editOrigKey, setEditOrigKey] = useState('C');
  const [editTargetKey, setEditTargetKey] = useState('C');
  const [editContent, setEditContent] = useState('');
  const [editTemp, setEditTemp] = useState(false);

  // Sync theme
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(STORAGE_THEME_KEY, theme);
  }, [theme]);

  // Persist local cache
  useEffect(() => {
    localStorage.setItem(STORAGE_SONGS_KEY, JSON.stringify(songs));
  }, [songs]);

  useEffect(() => {
    localStorage.setItem(STORAGE_SETLIST_KEY, JSON.stringify(setlistIds));
  }, [setlistIds]);

  useEffect(() => {
    localStorage.setItem(STORAGE_FOLDERS_KEY, JSON.stringify(folders));
  }, [folders]);

  // Auth state listener (DEMO multi-user)
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthLoading(false);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session ?? null);
      setAuthLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      if (event === 'PASSWORD_RECOVERY') {
        setIsRecoveryMode(true);
      }
      setAuthLoading(false);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  // Ensure personal workspace, process ?join=CODE invite, and load workspace list
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !session?.user) return;
    const sb = supabase;
    (async () => {
      const { data: personalId } = await sb.rpc('ensure_personal_workspace');
      if (pendingJoinCode) {
        const { data: joined, error: jErr } = await sb.rpc('join_workspace_by_code', {
          p_code: pendingJoinCode
        });
        if (!jErr && joined) {
          setStatusMsg(`✅ Вы вступили в группу «${joined.name}»!`);
          setActiveWorkspaceId(joined.id);
        } else if (jErr) {
          setStatusMsg(`⚠️ ${jErr.message}`);
        }
        setPendingJoinCode(null);
        window.history.replaceState({}, '', window.location.pathname);
      }

      const { data: wsRows } = await sb
        .from('workspaces')
        .select('id, name, kind, owner_id, invite_code')
        .order('kind', { ascending: false })
        .order('created_at', { ascending: true });

      if (wsRows && wsRows.length > 0) {
        setWorkspaces(wsRows as Workspace[]);
        setActiveWorkspaceId((prev) =>
          prev && wsRows.some((w) => w.id === prev) ? prev : (personalId || wsRows[0].id)
        );
      }
    })();
  }, [session?.user?.id]);

  // Load songs + folders strictly for the ACTIVE workspace
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !session?.user || !activeWorkspaceId) return;
    const sb = supabase;
    sb.from('songs')
      .select('*')
      .eq('workspace_id', activeWorkspaceId)
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (!error && data) {
          const validIds = new Set(data.map((s) => s.id));
          setSongs(data as Song[]);
          setActiveSongId(data[0]?.id || '');
          setSetlistIds((prev) => prev.filter((id) => validIds.has(id)));
        }
      });

    Promise.all([
      sb
        .from('setlists')
        .select('id, title, event_date')
        .eq('workspace_id', activeWorkspaceId)
        .order('event_date', { ascending: true })
        .order('created_at', { ascending: false }),
      sb.from('setlist_items').select('setlist_id, song_id, position').order('position', { ascending: true })
    ]).then(([slRes, itemsRes]) => {
      if (!slRes.error && slRes.data) {
        const itemsByList = new Map<string, string[]>();
        if (!itemsRes.error && itemsRes.data) {
          for (const row of itemsRes.data) {
            const list = itemsByList.get(row.setlist_id) || [];
            list.push(row.song_id);
            itemsByList.set(row.setlist_id, list);
          }
        }
        setFolders(
          slRes.data.map((f) => ({
            id: f.id,
            title: f.title,
            event_date: f.event_date || null,
            songIds: itemsByList.get(f.id) || []
          }))
        );
        setActiveFolderId('ALL');
      }
    });
  }, [session?.user?.id, activeWorkspaceId]);

  // Keyboard shortcuts: Ctrl+K for search, Escape to close sidebar
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setTab('library');
        setTimeout(() => searchRef.current?.focus(), 40);
      } else if (e.key === 'Escape') {
        setSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const activeSong = useMemo(
    () => songs.find((s) => s.id === activeSongId) || songs[0] || null,
    [songs, activeSongId]
  );

  const uniqueKeys = useMemo(() => {
    const set = new Set(songs.map((s) => normalizeKeyToken(s.target_key)));
    return Array.from(set).sort();
  }, [songs]);

  const activeFolder = useMemo(
    () => (activeFolderId === 'ALL' ? null : folders.find((f) => f.id === activeFolderId) || null),
    [activeFolderId, folders]
  );

  const filteredSongs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const folderSet = activeFolder && !folderShowAll ? new Set(activeFolder.songIds) : null;
    const base = songs.filter((s) => {
      if (folderSet && !folderSet.has(s.id)) return false;
      if (keyFilter !== 'ALL' && normalizeKeyToken(s.target_key) !== keyFilter) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.artist.toLowerCase().includes(q) ||
        s.target_key.toLowerCase().includes(q) ||
        s.raw_content.toLowerCase().includes(q)
      );
    });

    if (sortMode === 'title') {
      return [...base].sort((a, b) => a.title.localeCompare(b.title, 'ru'));
    }
    if (sortMode === 'key') {
      return [...base].sort((a, b) => a.target_key.localeCompare(b.target_key));
    }
    if (sortMode === 'telegram') {
      return [...base].sort((a, b) => (a.source_type === 'telegram' ? -1 : 1) - (b.source_type === 'telegram' ? -1 : 1));
    }
    if (activeFolder && sortMode === 'newest') {
      const orderMap = new Map(activeFolder.songIds.map((id, i) => [id, i]));
      return [...base].sort((a, b) => (orderMap.get(a.id) ?? 999) - (orderMap.get(b.id) ?? 999));
    }
    return base;
  }, [songs, search, keyFilter, sortMode, activeFolder, folderShowAll]);

  const selectedSetlistSongs = useMemo(
    () => setlistIds.map((id) => songs.find((s) => s.id === id)).filter(Boolean) as Song[],
    [setlistIds, songs]
  );

  // Real multi-page A4 pagination (measures actual song card heights offscreen)
  useEffect(() => {
    if (selectedSetlistSongs.length === 0) {
      setA4Pages([]);
      return;
    }
    const PAGE_USABLE_PX = 1055; // ~279mm usable height inside A4 (297mm - margins)
    const GAP_PX = 13.5;         // ~3.5mm vertical gap between songs

    const raf = requestAnimationFrame(() => {
      const container = measureRef.current;
      if (!container) return;
      const cards = Array.from(container.children) as HTMLElement[];
      const heights = new Map<string, number>();
      cards.forEach((el, i) => {
        const song = selectedSetlistSongs[i];
        if (song) heights.set(song.id, el.getBoundingClientRect().height || 180);
      });

      const pages: Song[][][] = [];
      const pageColHeights: number[][] = [];

      if (printSmartPack) {
        // Smart Fit (First-Fit): pack songs into any existing page/column with enough free height!
        // Sort a copy by height descending for tighter packing across pages (saves paper)
        const ordered = [...selectedSetlistSongs].sort(
          (a, b) => (heights.get(b.id) ?? 180) - (heights.get(a.id) ?? 180)
        );

        for (const song of ordered) {
          const h = heights.get(song.id) ?? 180;
          let placed = false;

          for (let p = 0; p < pages.length; p++) {
            // Find the column on page p where the song fits with the most remaining room (best balance)
            let bestCol = -1;
            let bestHeight = Infinity;
            for (let c = 0; c < printCols; c++) {
              const cur = pageColHeights[p][c];
              const needed = cur > 0 ? h + GAP_PX : h;
              if (cur + needed <= PAGE_USABLE_PX && cur < bestHeight) {
                bestHeight = cur;
                bestCol = c;
              }
            }
            if (bestCol !== -1) {
              const cur = pageColHeights[p][bestCol];
              pages[p][bestCol].push(song);
              pageColHeights[p][bestCol] = cur + (cur > 0 ? GAP_PX : 0) + h;
              placed = true;
              break;
            }
          }

          if (!placed) {
            const newPage: Song[][] = Array.from({ length: printCols }, () => []);
            const newHeights = Array(printCols).fill(0);
            newPage[0].push(song);
            newHeights[0] = h;
            pages.push(newPage);
            pageColHeights.push(newHeights);
          }
        }
      } else {
        // Strict manual order (← / →)
        let currentPage: Song[][] = Array.from({ length: printCols }, () => []);
        let colHeights = Array(printCols).fill(0);
        let colIdx = 0;

        for (const song of selectedSetlistSongs) {
          const h = heights.get(song.id) ?? 180;
          const needed = colHeights[colIdx] > 0 ? h + GAP_PX : h;

          if (colHeights[colIdx] > 0 && colHeights[colIdx] + needed > PAGE_USABLE_PX) {
            if (colIdx + 1 < printCols) {
              colIdx += 1;
            } else {
              pages.push(currentPage);
              currentPage = Array.from({ length: printCols }, () => []);
              colHeights = Array(printCols).fill(0);
              colIdx = 0;
            }
          }

          currentPage[colIdx].push(song);
          colHeights[colIdx] += (colHeights[colIdx] > 0 ? GAP_PX : 0) + h;
        }

        if (currentPage.some((col) => col.length > 0)) {
          pages.push(currentPage);
        }
      }
      setA4Pages(pages);
    });

    return () => cancelAnimationFrame(raf);
  }, [selectedSetlistSongs, printCols, printMode, printFontPt, printColored, printSmartPack, tab]);

  function toggleSetlistSong(id: string) {
    const adding = !setlistIds.includes(id);
    setSetlistIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

    // If a performance folder is active, persist song membership into that folder too
    if (activeFolder) {
      setFolders((prev) =>
        prev.map((f) => {
          if (f.id !== activeFolder.id) return f;
          const nextIds = f.songIds.includes(id)
            ? f.songIds.filter((x) => x !== id)
            : [...f.songIds, id];
          return { ...f, songIds: nextIds };
        })
      );
      if (isSupabaseConfigured && supabase && !activeFolder.id.startsWith('local-folder-') && !id.startsWith('seed-') && !id.startsWith('local-')) {
        if (adding) {
          supabase.from('setlist_items').upsert({
            setlist_id: activeFolder.id,
            song_id: id,
            position: activeFolder.songIds.length
          }).then(() => {});
        } else {
          supabase.from('setlist_items').delete().eq('setlist_id', activeFolder.id).eq('song_id', id).then(() => {});
        }
      }
    }
  }

  function selectFolder(folderId: string) {
    setActiveFolderId(folderId);
    setFolderShowAll(false);
    if (folderId === 'ALL') return;
    const found = folders.find((f) => f.id === folderId);
    if (found) {
      setSetlistIds(found.songIds);
    }
  }

  async function handleCreateFolder(e: React.FormEvent) {
    e.preventDefault();
    const title = newFolderTitle.trim();
    if (!title) return;
    const newFolder: SetlistFolder = {
      id: `local-folder-${Date.now()}`,
      title,
      event_date: newFolderDate || null,
      songIds: []
    };

    if (isSupabaseConfigured && supabase && session?.user && activeWorkspaceId) {
      const { data, error } = await supabase
        .from('setlists')
        .insert({
          title,
          event_date: newFolderDate || null,
          owner_id: session.user.id,
          workspace_id: activeWorkspaceId
        })
        .select('id, title, event_date')
        .single();
      if (!error && data) {
        newFolder.id = data.id;
      }
    }

    setFolders((prev) => [newFolder, ...prev]);
    setActiveFolderId(newFolder.id);
    setFolderShowAll(true);
    setSetlistIds([]);
    setNewFolderTitle('');
    setShowNewFolder(false);
    setStatusMsg(`✅ Создана папка выступления: «${newFolder.title}»`);
  }

  async function handleDeleteFolder(folder: SetlistFolder) {
    if (!window.confirm(`Удалить папку «${folder.title}»? Сами песни останутся в библиотеке.`)) return;
    if (isSupabaseConfigured && supabase && !folder.id.startsWith('local-folder-')) {
      await supabase.from('setlists').delete().eq('id', folder.id);
    }
    setFolders((prev) => prev.filter((f) => f.id !== folder.id));
    if (activeFolderId === folder.id) {
      setActiveFolderId('ALL');
    }
    setStatusMsg(`🗑 Папка «${folder.title}» удалена.`);
  }

  function moveSetlistItem(songId: string, dir: -1 | 1) {
    setSetlistIds((prev) => {
      const validIds = new Set(songs.map((s) => s.id));
      const clean = prev.filter((id) => validIds.has(id));
      const idx = clean.indexOf(songId);
      const target = idx + dir;
      if (idx === -1 || target < 0 || target >= clean.length) return clean;
      [clean[idx], clean[target]] = [clean[target], clean[idx]];
      return clean;
    });
  }

  function updateSongKey(songId: string, newKey: string) {
    setSongs((prev) =>
      prev.map((s) => (s.id === songId ? { ...s, target_key: newKey } : s))
    );
    if (isSupabaseConfigured && supabase && !songId.startsWith('seed-') && !songId.startsWith('local-')) {
      supabase.from('songs').update({ target_key: newKey }).eq('id', songId).then(() => {});
    }
  }

  function shiftSongKey(song: Song, delta: number) {
    const majors = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'H'];
    const isMinor = song.target_key.endsWith('m');
    const base = song.target_key.replace(/m$/, '');
    const normalized = base === 'B' ? 'H' : base === 'Db' ? 'C#' : base === 'D#' ? 'Eb' : base === 'Gb' ? 'F#' : base === 'G#' ? 'Ab' : base === 'A#' ? 'Bb' : base;
    const idx = majors.indexOf(normalized);
    if (idx === -1) return;
    const nextIdx = ((idx + delta) % 12 + 12) % 12;
    updateSongKey(song.id, majors[nextIdx] + (isMinor ? 'm' : ''));
  }

  async function handleImportByLink() {
    const parsedInput = parseKeyFromText(linkInput);
    const url = parsedInput.url;
    const targetKey = importTargetKey || parsedInput.key || '';

    if (!url) {
      setStatusMsg('Вставьте ссылку на песню (например, https://holychords.pro/47474 A).');
      return;
    }

    setImportBusy(true);
    setStatusMsg('Извлекаю аккорды и текст...');
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (session?.access_token) {
        headers.Authorization = `Bearer ${session.access_token}`;
      }
      const resp = await fetch('/api/parse-song', {
        method: 'POST',
        headers,
        body: JSON.stringify({ url, targetKey: targetKey || undefined })
      });
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'Не удалось разобрать ссылку');
      }

      const incoming: Song = {
        id: `local-${Date.now()}`,
        title: data.song.title,
        artist: data.song.artist,
        original_key: data.song.original_key,
        target_key: data.song.target_key,
        source_url: data.song.source_url,
        source_type: 'web-link',
        language: data.song.language,
        raw_content: data.song.raw_content,
        tags: [data.song.language || 'worship'],
        is_temporary: manualTemp,
        created_at: new Date().toISOString()
      };

      if (isSupabaseConfigured && supabase && session?.user && activeWorkspaceId) {
        const { data: saved, error } = await supabase
          .from('songs')
          .insert({
            title: incoming.title,
            artist: incoming.artist,
            original_key: incoming.original_key,
            target_key: incoming.target_key,
            source_url: incoming.source_url,
            source_type: 'web-link',
            language: incoming.language,
            raw_content: incoming.raw_content,
            tags: incoming.tags,
            is_temporary: incoming.is_temporary,
            owner_id: session.user.id,
            workspace_id: activeWorkspaceId
          })
          .select('*')
          .single();
        if (!error && saved) incoming.id = saved.id;
      }

      setSongs((prev) => [incoming, ...prev]);
      setActiveSongId(incoming.id);
      setSetlistIds((prev) => [...prev, incoming.id]);
      setLinkInput('');
      setStatusMsg(`✅ Загружено: «${incoming.title}» в тональности ${incoming.target_key}`);
      setTab('viewer');
    } catch (err) {
      setStatusMsg(
        `⚠️ ${err instanceof Error ? err.message : 'Сервер парсинга недоступен в dev-режиме — используйте форму ручного ввода ниже.'}`
      );
    } finally {
      setImportBusy(false);
    }
  }

  async function handleSaveManual(e: React.FormEvent) {
    e.preventDefault();
    if (!manualTitle.trim() || !manualContent.trim()) {
      setStatusMsg('Укажите название песни и текст с аккордами.');
      return;
    }

    const newSong: Song = {
      id: `local-${Date.now()}`,
      title: manualTitle.trim(),
      artist: manualArtist.trim() || 'Sion',
      original_key: manualKey,
      target_key: manualKey,
      source_type: 'manual',
      raw_content: manualContent.trim(),
      tags: ['manual'],
      is_temporary: manualTemp,
      created_at: new Date().toISOString()
    };

    if (isSupabaseConfigured && supabase && session?.user && activeWorkspaceId) {
      const { data: saved, error } = await supabase
        .from('songs')
        .insert({
          title: newSong.title,
          artist: newSong.artist,
          original_key: newSong.original_key,
          target_key: newSong.target_key,
          source_type: 'manual',
          raw_content: newSong.raw_content,
          tags: newSong.tags,
          is_temporary: newSong.is_temporary,
          owner_id: session.user.id,
          workspace_id: activeWorkspaceId
        })
        .select('*')
        .single();
      if (!error && saved) newSong.id = saved.id;
    }

    setSongs((prev) => [newSong, ...prev]);
    setActiveSongId(newSong.id);
    setManualTitle('');
    setManualArtist('');
    setManualContent('');
    setShowAdd(false);
    setStatusMsg(`✅ Сохранено: «${newSong.title}» (${newSong.target_key})`);
    setTab('viewer');
  }

  function openEditor(song: Song) {
    setEditTitle(song.title);
    setEditArtist(song.artist || '');
    setEditOrigKey(normalizeKeyToken(song.original_key));
    setEditTargetKey(normalizeKeyToken(song.target_key));
    setEditContent(song.raw_content);
    setEditTemp(Boolean(song.is_temporary));
    setIsEditing(true);
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeSong || !editTitle.trim() || !editContent.trim()) {
      setStatusMsg('Название и текст песни не могут быть пустыми.');
      return;
    }

    const updated: Song = {
      ...activeSong,
      title: editTitle.trim(),
      artist: editArtist.trim() || 'Sion',
      original_key: editOrigKey,
      target_key: editTargetKey,
      raw_content: editContent.trim(),
      is_temporary: editTemp
    };

    if (isSupabaseConfigured && supabase && !updated.id.startsWith('seed-') && !updated.id.startsWith('local-')) {
      const { error } = await supabase
        .from('songs')
        .update({
          title: updated.title,
          artist: updated.artist,
          original_key: updated.original_key,
          target_key: updated.target_key,
          raw_content: updated.raw_content,
          is_temporary: updated.is_temporary,
          updated_at: new Date().toISOString()
        })
        .eq('id', updated.id);
      if (error) {
        setStatusMsg(`⚠️ Ошибка сохранения в Supabase: ${error.message}`);
        return;
      }
    }

    setSongs((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    setIsEditing(false);
    setStatusMsg(`✅ Песня «${updated.title}» обновлена.`);
  }

  async function handleDeleteSong(song: Song) {
    if (!window.confirm(`Удалить песню «${song.title}»?`)) return;

    if (isSupabaseConfigured && supabase && !song.id.startsWith('seed-') && !song.id.startsWith('local-')) {
      const { error } = await supabase.from('songs').delete().eq('id', song.id);
      if (error) {
        setStatusMsg(`⚠️ Ошибка удаления из Supabase: ${error.message}`);
        return;
      }
    }

    const remaining = songs.filter((s) => s.id !== song.id);
    setSongs(remaining);
    setSetlistIds((prev) => prev.filter((id) => id !== song.id));
    setIsEditing(false);
    if (activeSongId === song.id) {
      setActiveSongId(remaining[0]?.id || '');
      setTab('library');
    }
    setStatusMsg(`🗑 Удалено: «${song.title}»`);
  }

  function handleExportTxt(song: Song) {
    const content =
      displayMode === 'chords'
        ? extractChordsOnlyContent(song.raw_content, song.original_key, song.target_key)
        : displayMode === 'lyrics'
          ? extractLyricsOnlyContent(song.raw_content)
          : transposeContent(song.raw_content, song.original_key, song.target_key);

    const blob = new Blob([`${song.title} — Тон: ${song.target_key}\n${song.artist}\n\n${content}\n`], {
      type: 'text/plain;charset=utf-8'
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${song.title.replace(/[^\p{L}\p{N}_-]+/gu, '_')}_${song.target_key}.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function renderSectionLines(lines: string[], mode: DisplayMode, isA4: boolean) {
    const chordCls = isA4 ? 'a4-chord' : 'line-chord';
    const lyricCls = isA4 ? (mode === 'lyrics' ? 'a4-lyric a4-lyric-wrap' : 'a4-lyric') : 'line-lyric';
    const pairCls = isA4 ? 'a4-pair' : 'chord-lyric-pair';

    const nodes: React.ReactNode[] = [];
    for (let j = 0; j < lines.length; j++) {
      const line = lines[j];
      const next = lines[j + 1];
      const lineIsChord = isChordLine(line);
      const nextIsLyric = next !== undefined && !isChordLine(next);

      if (mode === 'both' && lineIsChord && nextIsLyric) {
        const segs = buildChordLyricSegments(line, next);
        nodes.push(
          <div className={pairCls} key={j}>
            {segs.map((seg, k) => (
              <span className={isA4 ? 'a4-seg' : 'cl-seg'} key={k}>
                <span className={chordCls}>{seg.chord}</span>
                <span className={lyricCls}>{seg.lyric}</span>
              </span>
            ))}
          </div>
        );
        j += 1;
      } else {
        nodes.push(
          <div className={lineIsChord ? chordCls : lyricCls} key={j}>
            {line}
          </div>
        );
      }
    }
    return nodes;
  }

  function renderSongText(song: Song, mode: DisplayMode) {
    const content =
      mode === 'chords'
        ? extractChordsOnlyContent(song.raw_content, song.original_key, song.target_key)
        : mode === 'lyrics'
          ? extractLyricsOnlyContent(song.raw_content)
          : transposeContent(song.raw_content, song.original_key, song.target_key);

    const blocks = splitIntoSections(content);
    return blocks.map((b, i) => (
      <div className={`sec-block ${b.kind}`} key={i}>
        {b.header && <div className="sec-label">{b.header}</div>}
        {renderSectionLines(b.lines, mode, false)}
      </div>
    ));
  }

  function renderA4Song(song: Song, mode: DisplayMode) {
    const content =
      mode === 'chords'
        ? extractChordsOnlyContent(song.raw_content, song.original_key, song.target_key)
        : mode === 'lyrics'
          ? extractLyricsOnlyContent(song.raw_content)
          : transposeContent(song.raw_content, song.original_key, song.target_key);

    const blocks = splitIntoSections(content);
    return (
      <div className="a4-song" key={song.id}>
        <div className="a4-song-hdr">
          <span>{song.title}</span>
          <span className="a4-song-key">{song.target_key}</span>
        </div>
        <div className="a4-song-body">
          {blocks.map((b, i) => (
            <div className={`a4-sec ${b.kind}`} key={i}>
              {b.header && <div className="a4-sec-lbl">{b.header}</div>}
              {renderSectionLines(b.lines, mode, true)}
            </div>
          ))}
        </div>
      </div>
    );
  }

  function handlePrintA4() {
    const prevTitle = document.title;
    const date = new Date().toISOString().slice(0, 10);
    document.title = `Songs-and-Chords-Sion_${date}`;
    window.print();
    setTimeout(() => {
      document.title = prevTitle;
    }, 300);
  }

  async function handleCreateGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !session?.user || !newGroupName.trim()) return;
    const { data, error } = await supabase
      .from('workspaces')
      .insert({ name: newGroupName.trim(), kind: 'group', owner_id: session.user.id })
      .select('id, name, kind, owner_id, invite_code')
      .single();
    if (error || !data) {
      setStatusMsg(`⚠️ Не удалось создать группу: ${error?.message || 'ошибка'}`);
      return;
    }
    await supabase.from('workspace_members').insert({
      workspace_id: data.id,
      user_id: session.user.id,
      role: 'owner'
    });
    setWorkspaces((prev) => [...prev, data as Workspace]);
    setActiveWorkspaceId(data.id);
    setNewGroupName('');
    setSidebarOpen(false);
    setStatusMsg(`✅ Создана группа «${data.name}»! Код приглашения: ${data.invite_code}`);
  }

  async function handleJoinGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !joinCodeInput.trim()) return;
    const { data, error } = await supabase.rpc('join_workspace_by_code', { p_code: joinCodeInput.trim() });
    if (error || !data) {
      setStatusMsg(`⚠️ ${error?.message || 'Группа не найдена'}`);
      return;
    }
    const { data: wsRows } = await supabase
      .from('workspaces')
      .select('id, name, kind, owner_id, invite_code')
      .order('kind', { ascending: false })
      .order('created_at', { ascending: true });
    if (wsRows) setWorkspaces(wsRows as Workspace[]);
    setActiveWorkspaceId(data.id);
    setJoinCodeInput('');
    setSidebarOpen(false);
    setStatusMsg(`✅ Вы вступили в группу «${data.name}»!`);
  }

  function handleCopyInvite(ws: Workspace) {
    if (!ws.invite_code) return;
    const link = `${window.location.origin}/?join=${ws.invite_code}`;
    navigator.clipboard?.writeText(link).catch(() => {});
    setStatusMsg(`📋 Ссылка-приглашение скопирована: ${link}`);
  }

  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) || null;
  const capoTips = activeSong ? getCapoSuggestions(activeSong.target_key) : [];

  if (isSupabaseConfigured && authLoading) {
    return (
      <div className="auth-shell">
        <div className="hint">Загрузка...</div>
      </div>
    );
  }

  if (isSupabaseConfigured && (!session || isRecoveryMode)) {
    return (
      <AuthGate
        pendingJoinCode={pendingJoinCode}
        isRecoveryMode={isRecoveryMode}
        onRecoveryDone={() => setIsRecoveryMode(false)}
      />
    );
  }

  const personalWorkspaces = workspaces.filter((w) => w.kind === 'personal');
  const groupWorkspaces = workspaces.filter((w) => w.kind === 'group');
  const userEmail = session?.user?.email || '';
  const userInitial = (userEmail[0] || 'U').toUpperCase();

  return (
    <div className="shell-layout">
      {sidebarOpen && (
        <div className="sidebar-backdrop no-print" onClick={() => setSidebarOpen(false)} />
      )}

      {/* OpenCode-style Left Sidebar (fixed on desktop, drawer on mobile) */}
      <aside className={`sidebar no-print ${sidebarOpen ? 'open' : ''}`}>
        <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
          <div className="brand">
            <div className="brand-mark">S</div>
            <div style={{ minWidth: 0 }}>
              <div className="brand-title">Songs &amp; Chords</div>
              <div className="brand-sub">DEMO v0.8.2</div>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn sidebar-close-btn"
            onClick={() => setSidebarOpen(false)}
            aria-label="Закрыть панель"
          >
            ×
          </button>
        </div>

        <div className="sidebar-section">
          <div className="sidebar-heading">Личное</div>
          {personalWorkspaces.map((ws) => (
            <button
              key={ws.id}
              type="button"
              className={`sidebar-item ${activeWorkspaceId === ws.id ? 'active' : ''}`}
              onClick={() => {
                setActiveWorkspaceId(ws.id);
                setSidebarOpen(false);
              }}
            >
              <span>🔒 {ws.name}</span>
            </button>
          ))}
        </div>

        <div className="sidebar-section">
          <div className="sidebar-heading">Группы / Семья</div>
          {groupWorkspaces.length === 0 ? (
            <div className="hint" style={{ padding: '0 6px' }}>
              Пока нет групп. Создай свою ниже или вступи по коду друга.
            </div>
          ) : (
            groupWorkspaces.map((ws) => (
              <div key={ws.id} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <button
                  type="button"
                  className={`sidebar-item ${activeWorkspaceId === ws.id ? 'active' : ''}`}
                  onClick={() => {
                    setActiveWorkspaceId(ws.id);
                    setSidebarOpen(false);
                  }}
                >
                  <span>👥 {ws.name}</span>
                </button>
                {activeWorkspaceId === ws.id && ws.invite_code && (
                  <div className="sidebar-card" style={{ padding: 8 }}>
                    <div className="hint">
                      Код приглашения: <strong className="mono">{ws.invite_code}</strong>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ width: '100%' }}
                      onClick={() => handleCopyInvite(ws)}
                    >
                      Копировать ссылку
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        <div className="sidebar-section">
          <div className="sidebar-heading">Добавить группу</div>
          <form onSubmit={handleCreateGroup} className="sidebar-card">
            <div className="sidebar-card-title">Создать новую группу</div>
            <input
              className="input"
              style={{ width: '100%', padding: '7px 9px', fontSize: 12.5 }}
              placeholder="Название (напр. Sion)"
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
            />
            <button type="submit" className="btn btn-primary btn-sm" style={{ width: '100%' }}>
              + Создать группу
            </button>
          </form>

          <form onSubmit={handleJoinGroup} className="sidebar-card">
            <div className="sidebar-card-title">Вступить по коду друга</div>
            <input
              className="input mono"
              style={{ width: '100%', padding: '7px 9px', fontSize: 12.5 }}
              placeholder="Код (8 символов)"
              value={joinCodeInput}
              onChange={(e) => setJoinCodeInput(e.target.value)}
            />
            <button type="submit" className="btn btn-sm" style={{ width: '100%' }}>
              Вступить в группу
            </button>
          </form>
        </div>

        <div className="sidebar-footer">
          {session && (
            <>
              <div className="user-row">
                <div className="user-avatar">{userInitial}</div>
                <div className="user-email" title={userEmail}>
                  {userEmail}
                </div>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ flex: 1 }}
                  onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                >
                  {theme === 'dark' ? '☀ Светлая' : '◐ Тёмная'}
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ flex: 1 }}
                  onClick={() => supabase?.auth.signOut()}
                >
                  Выйти
                </button>
              </div>
            </>
          )}
        </div>
      </aside>

      <div className="shell-content">
        <div className="app" style={{ width: '100%' }}>
          {/* Top Bar */}
          <header className="topbar no-print">
            <div className="row" style={{ flexWrap: 'nowrap', gap: 8, minWidth: 0 }}>
              <button
                type="button"
                className="icon-btn sidebar-toggle-btn"
                onClick={() => setSidebarOpen(true)}
                aria-label="Открыть боковую панель"
              >
                ☰
              </button>
              <div className="brand" style={{ minWidth: 0 }}>
                <div style={{ minWidth: 0 }}>
                  <div className="brand-title">
                    {activeWorkspace ? `${activeWorkspace.kind === 'personal' ? '🔒 ' : '👥 '}${activeWorkspace.name}` : 'Songs and Chords Sion'}
                  </div>
                  <div className="brand-sub">DEMO v0.8.1 • worship chord book</div>
                </div>
              </div>
            </div>

            <nav className="desktop-nav">
              <button className={`nav-tab ${tab === 'library' ? 'active' : ''}`} onClick={() => setTab('library')}>
                Библиотека ({songs.length})
              </button>
              <button className={`nav-tab ${tab === 'viewer' ? 'active' : ''}`} onClick={() => setTab('viewer')}>
                Просмотр
              </button>
              <button className={`nav-tab ${tab === 'setlist' ? 'active' : ''}`} onClick={() => setTab('setlist')}>
                Сет-лист / A4 ({selectedSetlistSongs.length})
              </button>
            </nav>

            <div className="topbar-actions">
              <span className="pill-status">DEMO</span>
            </div>
          </header>

          <main className="main">
        {statusMsg && (
          <div className="status-msg no-print row" style={{ justifyContent: 'space-between' }}>
            <span>{statusMsg}</span>
            <button className="btn btn-sm" onClick={() => setStatusMsg(null)}>×</button>
          </div>
        )}

        {/* ==================== TAB 1: LIBRARY ==================== */}
        {tab === 'library' && (
          <>
            {/* Folders / Planned Performances Tabs */}
            <section className="panel no-print" style={{ padding: '10px 12px', gap: 8 }}>
              <div className="folder-bar">
                <button
                  type="button"
                  className={`folder-tab ${activeFolderId === 'ALL' ? 'active' : ''}`}
                  onClick={() => selectFolder('ALL')}
                >
                  Все песни <span className="folder-count">{songs.length}</span>
                </button>
                {folders.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={`folder-tab ${activeFolderId === f.id ? 'active' : ''}`}
                    onClick={() => selectFolder(f.id)}
                  >
                    <span>{f.title}</span>
                    {f.event_date && <span className="folder-date">{f.event_date.slice(5).split('-').reverse().join('.')}</span>}
                    <span className="folder-count">{f.songIds.length}</span>
                  </button>
                ))}
                <button
                  type="button"
                  className="folder-tab folder-add"
                  onClick={() => setShowNewFolder((v) => !v)}
                >
                  {showNewFolder ? '× Закрыть' : '+ Выступление'}
                </button>
              </div>

              {showNewFolder && (
                <form onSubmit={handleCreateFolder} className="row" style={{ paddingTop: 2 }}>
                  <input
                    className="input input-grow"
                    placeholder="Название (например: Воскресенье, Молодёжка, Рождество)"
                    value={newFolderTitle}
                    onChange={(e) => setNewFolderTitle(e.target.value)}
                  />
                  <input
                    type="date"
                    className="input mono"
                    value={newFolderDate}
                    onChange={(e) => setNewFolderDate(e.target.value)}
                  />
                  <button type="submit" className="btn btn-primary btn-sm">
                    Создать
                  </button>
                </form>
              )}

              {activeFolder && (
                <div className="row" style={{ justifyContent: 'space-between', fontSize: 12 }}>
                  <span className="hint">
                    Папка: <strong>{activeFolder.title}</strong>
                    {activeFolder.event_date ? ` • ${activeFolder.event_date}` : ''} • отмечай галочками песни прямо ниже
                  </span>
                  <div className="row" style={{ gap: 6 }}>
                    <button
                      type="button"
                      className={`btn btn-sm ${folderShowAll ? 'btn-primary' : ''}`}
                      onClick={() => setFolderShowAll((v) => !v)}
                    >
                      {folderShowAll ? 'Только в папке' : '+ Добавить песни'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        setSetlistIds(activeFolder.songIds);
                        setTab('setlist');
                      }}
                    >
                      Печать А4 →
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => handleDeleteFolder(activeFolder)}
                    >
                      Удалить
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* Quick Add by Link + Target Key */}
            <section className="panel no-print">
              <div className="panel-header">
                <span className="panel-title">Импорт по ссылке + выбор тональности</span>
                <button className="btn btn-sm" onClick={() => setShowAdd((v) => !v)}>
                  {showAdd ? 'Скрыть ручной ввод' : '+ Ручной ввод'}
                </button>
              </div>
              <div className="row">
                <input
                  className="input input-grow"
                  placeholder="Вставь ссылку (holychords.pro / resursecrestine.ro / share.google)..."
                  value={linkInput}
                  onChange={(e) => setLinkInput(e.target.value)}
                />
                <select
                  className="select mono"
                  value={importTargetKey}
                  onChange={(e) => setImportTargetKey(e.target.value)}
                  title="Тональность загрузки"
                >
                  <option value="">Тон: Авто</option>
                  {KEY_OPTIONS.map((k) => (
                    <option key={k} value={k}>
                      Тон: {k === 'H' ? 'H / B' : k}
                    </option>
                  ))}
                </select>
                <button className="btn btn-primary" disabled={importBusy} onClick={handleImportByLink}>
                  {importBusy ? 'Загрузка...' : 'Вытянуть'}
                </button>
              </div>
              <div className="hint">
                В Telegram-боте работает точно так же: отправь <code>https://holychords.pro/47474 A</code> — песня сразу появится здесь.
              </div>

              {showAdd && (
                <form onSubmit={handleSaveManual} className="panel" style={{ background: 'var(--bg)' }}>
                  <div className="row">
                    <input
                      className="input input-grow"
                      placeholder="Название песни"
                      value={manualTitle}
                      onChange={(e) => setManualTitle(e.target.value)}
                    />
                    <input
                      className="input input-grow"
                      placeholder="Исполнитель"
                      value={manualArtist}
                      onChange={(e) => setManualArtist(e.target.value)}
                    />
                    <select className="select mono" value={manualKey} onChange={(e) => setManualKey(e.target.value)}>
                      {KEY_OPTIONS.map((k) => (
                        <option key={k} value={k}>
                          {k === 'H' ? 'H / B' : k}
                        </option>
                      ))}
                    </select>
                  </div>
                  <textarea
                    className="textarea mono"
                    placeholder={'Куплет 1:\nC          G\nПример строки с аккордами...'}
                    value={manualContent}
                    onChange={(e) => setManualContent(e.target.value)}
                  />
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <label className="hint row" style={{ cursor: 'pointer' }}>
                      <input type="checkbox" checked={manualTemp} onChange={(e) => setManualTemp(e.target.checked)} />
                      Временное сохранение
                    </label>
                    <button type="submit" className="btn btn-primary">
                      Сохранить песню
                    </button>
                  </div>
                </form>
              )}
            </section>

            {/* Search & Key Filter */}
            <section className="panel no-print">
              <div className="row">
                <input
                  ref={searchRef}
                  className="input input-grow"
                  placeholder="Поиск по названию, тексту или исполнителю (Ctrl+K)..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <select
                  className="select"
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  title="Сортировка"
                >
                  <option value="newest">Сначала новые</option>
                  <option value="title">По названию (А–Я)</option>
                  <option value="key">По тональности</option>
                  <option value="telegram">Из Telegram</option>
                </select>
                {search && (
                  <button className="btn btn-sm" onClick={() => setSearch('')}>
                    Очистить
                  </button>
                )}
              </div>
              <div className="chips">
                <button className={`chip ${keyFilter === 'ALL' ? 'active' : ''}`} onClick={() => setKeyFilter('ALL')}>
                  Все ({songs.length})
                </button>
                {uniqueKeys.map((k) => (
                  <button
                    key={k}
                    className={`chip mono ${keyFilter === k ? 'active' : ''}`}
                    onClick={() => setKeyFilter(k)}
                  >
                    {k}
                  </button>
                ))}
              </div>
            </section>

            {/* Songs List */}
            <section className="song-list no-print">
              {filteredSongs.map((s) => {
                const checked = setlistIds.includes(s.id);
                return (
                  <div key={s.id} className={`song-item ${checked ? 'selected' : ''}`}>
                    <input
                      type="checkbox"
                      className="song-check"
                      checked={checked}
                      onChange={() => toggleSetlistSong(s.id)}
                      title="Добавить в сет-лист / печать А4"
                    />
                    <div
                      className="song-meta"
                      onClick={() => {
                        setActiveSongId(s.id);
                        setTab('viewer');
                      }}
                    >
                      <div className="song-name">{s.title}</div>
                      <div className="song-artist">
                        {s.artist}
                        {s.source_type === 'telegram' ? ' • Telegram' : ''}
                        {s.is_temporary ? ' • временно' : ''}
                      </div>
                    </div>
                    <span className="key-badge">{s.target_key === 'H' ? 'H/B' : s.target_key}</span>
                  </div>
                );
              })}
              {filteredSongs.length === 0 && (
                <div className="panel hint" style={{ textAlign: 'center' }}>
                  Ничего не найдено по запросу.
                </div>
              )}
            </section>
          </>
        )}

        {/* ==================== TAB 2: VIEWER ==================== */}
        {tab === 'viewer' && activeSong && (
          <section className="panel">
            <div className="panel-header">
              <div>
                <div className="viewer-title">{activeSong.title}</div>
                <div className="viewer-sub">
                  {activeSong.artist}
                  {activeSong.structure_note ? ` • ${activeSong.structure_note}` : ''}
                </div>
              </div>
              <div className="row no-print">
                <button className="btn btn-sm" onClick={() => toggleSetlistSong(activeSong.id)}>
                  {setlistIds.includes(activeSong.id) ? '✓ В сет-листе' : '+ В сет-лист'}
                </button>
                <button
                  className="btn btn-sm"
                  onClick={() => (isEditing ? setIsEditing(false) : openEditor(activeSong))}
                >
                  {isEditing ? 'Отмена' : 'Править'}
                </button>
                <button className="btn btn-sm" onClick={() => handleExportTxt(activeSong)}>
                  .txt
                </button>
                <button
                  className="btn btn-sm"
                  title="Удалить песню"
                  onClick={() => handleDeleteSong(activeSong)}
                >
                  ×
                </button>
              </div>
            </div>

            {isEditing && (
              <form onSubmit={handleSaveEdit} className="panel no-print" style={{ background: 'var(--bg)' }}>
                <div className="row">
                  <input
                    className="input input-grow"
                    placeholder="Название песни"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                  />
                  <input
                    className="input input-grow"
                    placeholder="Исполнитель"
                    value={editArtist}
                    onChange={(e) => setEditArtist(e.target.value)}
                  />
                </div>
                <div className="row">
                  <label className="hint row" style={{ gap: 5 }}>
                    Исходная:
                    <select className="select mono" value={editOrigKey} onChange={(e) => setEditOrigKey(e.target.value)}>
                      {KEY_OPTIONS.map((k) => (
                        <option key={k} value={k}>
                          {k === 'H' ? 'H / B' : k}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="hint row" style={{ gap: 5 }}>
                    Рабочая:
                    <select className="select mono" value={editTargetKey} onChange={(e) => setEditTargetKey(e.target.value)}>
                      {KEY_OPTIONS.map((k) => (
                        <option key={k} value={k}>
                          {k === 'H' ? 'H / B' : k}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="hint row" style={{ cursor: 'pointer' }}>
                    <input type="checkbox" checked={editTemp} onChange={(e) => setEditTemp(e.target.checked)} />
                    Временная
                  </label>
                </div>
                <textarea
                  className="textarea mono"
                  style={{ minHeight: 220 }}
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                />
                <div className="row" style={{ justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn-sm" onClick={() => setIsEditing(false)}>
                    Отмена
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm">
                    Сохранить изменения
                  </button>
                </div>
              </form>
            )}

            {/* Controls: Display Mode + Transpose */}
            <div className="row no-print" style={{ justifyContent: 'space-between' }}>
              <div className="segmented">
                <button className={displayMode === 'both' ? 'active' : ''} onClick={() => setDisplayMode('both')}>
                  Аккорды + слова
                </button>
                <button className={displayMode === 'lyrics' ? 'active' : ''} onClick={() => setDisplayMode('lyrics')}>
                  Только слова
                </button>
                <button className={displayMode === 'chords' ? 'active' : ''} onClick={() => setDisplayMode('chords')}>
                  Только аккорды
                </button>
              </div>

              <div className="row">
                <button className="btn btn-sm mono" onClick={() => shiftSongKey(activeSong, -1)}>
                  −½
                </button>
                <select
                  className="select mono"
                  style={{ padding: '5px 8px', fontSize: 12.5 }}
                  value={normalizeKeyToken(activeSong.target_key)}
                  onChange={(e) => updateSongKey(activeSong.id, e.target.value)}
                >
                  {KEY_OPTIONS.map((k) => (
                    <option key={k} value={k}>
                      {k === 'H' ? 'H / B' : k}
                    </option>
                  ))}
                </select>
                <button className="btn btn-sm mono" onClick={() => shiftSongKey(activeSong, 1)}>
                  +½
                </button>
              </div>
            </div>

            {capoTips.length > 0 && displayMode !== 'lyrics' && (
              <div className="hint no-print">
                Capo:{' '}
                {capoTips.slice(0, 3).map((c, idx) => (
                  <span key={c.capo}>
                    {idx > 0 ? ' • ' : ''}
                    <code>
                      +{c.capo} ({c.shapeKey})
                    </code>
                  </span>
                ))}
              </div>
            )}

            {!activeSong.raw_content.split(/\r?\n/).some(isChordLine) && !isEditing && (
              <div className="no-chords-banner no-print">
                <span>
                  ℹ️ В этой песне пока нет строк с аккордами
                  {activeSong.source_url && /holychords\.pro/i.test(activeSong.source_url)
                    ? ' (HolyChords блокирует ботам загрузку аккордов).'
                    : '.'}
                </span>
                <button className="btn btn-primary btn-sm" onClick={() => openEditor(activeSong)}>
                  Вставить аккорды
                </button>
              </div>
            )}

            <div className="song-render">{renderSongText(activeSong, displayMode)}</div>
          </section>
        )}

        {/* ==================== TAB 3: SETLIST & A4 PRINT ==================== */}
        {tab === 'setlist' && (
          <>
            <section className="panel no-print">
              <div className="panel-header">
                <span className="panel-title">Сет-лист под А4 ({selectedSetlistSongs.length} песен)</span>
                <button className="btn btn-primary" onClick={handlePrintA4} disabled={selectedSetlistSongs.length === 0}>
                  Печать / Сохранить PDF
                </button>
              </div>

              <div className="row" style={{ justifyContent: 'space-between' }}>
                <div className="segmented">
                  <button className={printMode === 'chords' ? 'active' : ''} onClick={() => setPrintMode('chords')}>
                    Только аккорды
                  </button>
                  <button className={printMode === 'both' ? 'active' : ''} onClick={() => setPrintMode('both')}>
                    Аккорды + слова
                  </button>
                  <button className={printMode === 'lyrics' ? 'active' : ''} onClick={() => setPrintMode('lyrics')}>
                    Только слова
                  </button>
                </div>

                <div className="segmented">
                  <button className={printCols === 1 ? 'active' : ''} onClick={() => setPrintCols(1)}>
                    1 колонка
                  </button>
                  <button className={printCols === 2 ? 'active' : ''} onClick={() => setPrintCols(2)}>
                    2 колонки
                  </button>
                </div>

                <div className="segmented">
                  <button className={printColored ? 'active' : ''} onClick={() => setPrintColored(true)}>
                    Цветной PDF
                  </button>
                  <button className={!printColored ? 'active' : ''} onClick={() => setPrintColored(false)}>
                    Ч/Б PDF
                  </button>
                </div>

                <div className="segmented">
                  <button className={printSmartPack ? 'active' : ''} onClick={() => setPrintSmartPack(true)}>
                    Экономия бумаги
                  </button>
                  <button className={!printSmartPack ? 'active' : ''} onClick={() => setPrintSmartPack(false)}>
                    По порядку
                  </button>
                </div>

                <label className="hint row" style={{ gap: 6 }}>
                  Размер: <strong className="mono">{printFontPt}pt</strong>
                  <input
                    type="range"
                    min={7}
                    max={13}
                    step={0.5}
                    value={printFontPt}
                    onChange={(e) => setPrintFontPt(Number(e.target.value))}
                    style={{ width: 95, accentColor: 'var(--text)' }}
                  />
                </label>
              </div>

              {/* Order controls */}
              <div className="chips">
                {selectedSetlistSongs.map((s, idx) => (
                  <span key={s.id} className="chip row" style={{ gap: 2 }}>
                    <span>
                      {idx + 1}. {s.title} ({s.target_key})
                    </span>
                    <button
                      type="button"
                      disabled={idx === 0}
                      style={{
                        border: 'none',
                        background: 'none',
                        padding: '1px 5px',
                        fontWeight: 800,
                        opacity: idx === 0 ? 0.3 : 1
                      }}
                      onClick={() => moveSetlistItem(s.id, -1)}
                      title="Раньше"
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      disabled={idx === selectedSetlistSongs.length - 1}
                      style={{
                        border: 'none',
                        background: 'none',
                        padding: '1px 5px',
                        fontWeight: 800,
                        opacity: idx === selectedSetlistSongs.length - 1 ? 0.3 : 1
                      }}
                      onClick={() => moveSetlistItem(s.id, 1)}
                      title="Позже"
                    >
                      →
                    </button>
                    <button
                      type="button"
                      style={{ border: 'none', background: 'none', padding: '1px 5px', fontWeight: 800 }}
                      onClick={() => toggleSetlistSong(s.id)}
                      title="Убрать"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </section>

            {/* Live Multi-Page A4 Preview */}
            {selectedSetlistSongs.length > 0 ? (
              <>
                {/* Offscreen measurer matching exact column width */}
                <div
                  ref={measureRef}
                  className={`a4-measure ${printColored ? 'colored' : ''}`}
                  style={{
                    width: printCols === 2 ? '361px' : '737px',
                    fontSize: `${printFontPt}pt`
                  }}
                >
                  {selectedSetlistSongs.map((s) => renderA4Song(s, printMode))}
                </div>

                <div className="a4-stage">
                  {(a4Pages.length > 0 ? a4Pages : [[selectedSetlistSongs]]).map((cols, pageIdx, allPages) => (
                    <React.Fragment key={pageIdx}>
                      <div className="a4-sheet-meta">
                        <span>
                          Страница {pageIdx + 1} из {allPages.length} (А4, 210 × 297 мм)
                        </span>
                        <span>
                          {printCols} кол. • {printFontPt}pt • {printColored ? 'Цветные секции' : 'Ч/Б'}
                        </span>
                      </div>
                      <div
                        className={`a4-preview ${printColored ? 'colored' : ''}`}
                        style={{ fontSize: `${printFontPt}pt` }}
                      >
                        <div className={`a4-grid cols-${printCols}`} style={{ fontSize: `${printFontPt}pt` }}>
                          {cols.map((colSongs, cIdx) => (
                            <div className="a4-page-col" key={cIdx}>
                              {colSongs.map((s) => renderA4Song(s, printMode))}
                            </div>
                          ))}
                        </div>
                      </div>
                    </React.Fragment>
                  ))}
                </div>
              </>
            ) : (
              <div className="panel hint" style={{ textAlign: 'center' }}>
                Отметьте галочками нужные песни во вкладке «Библиотека».
              </div>
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Nav (OpenCode style) */}
      <nav className="bottom-nav no-print">
        <button className={`nav-tab ${tab === 'library' ? 'active' : ''}`} onClick={() => setTab('library')}>
          Песни ({songs.length})
        </button>
        <button className={`nav-tab ${tab === 'viewer' ? 'active' : ''}`} onClick={() => setTab('viewer')}>
          Просмотр
        </button>
        <button className={`nav-tab ${tab === 'setlist' ? 'active' : ''}`} onClick={() => setTab('setlist')}>
          A4 ({selectedSetlistSongs.length})
        </button>
      </nav>
        </div>
      </div>
    </div>
  );
}

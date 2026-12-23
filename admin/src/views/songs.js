// 音乐：管理网站左下角悬浮播放器里的歌曲（歌曲表 + 音频上传）。
import { supabase } from '../../../src/js/supabase.js';
import { esc, toast, confirmDialog, loading, fail } from '../crud.js';

const BUCKET = 'music';
const MAX_SIZE = 20971520; // 20 MB
const EXT_MIME = { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', wav: 'audio/wav', flac: 'audio/flac', webm: 'audio/webm' };
const MIME_EXT = { 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/flac': 'flac', 'audio/x-flac': 'flac', 'audio/webm': 'webm' };
const ACCEPT = '.mp3,.m4a,.aac,.ogg,.wav,.flac,.webm,audio/mpeg,audio/mp4,audio/aac,audio/ogg,audio/wav,audio/flac,audio/webm';

function missingTable(error) {
  const msg = String((error && error.message) || '');
  return (error && error.code === 'PGRST205') || /could not find the table|does not exist|schema cache/i.test(msg);
}

export async function renderSongs(out) {
  let rows = [];
  let editing = null;
  let busy = false;

  const load = async () => {
    const { data, error } = await supabase.from('songs').select('*').order('sort', { ascending: true }).order('created_at', { ascending: true });
    if (error) throw error;
    rows = data || [];
  };

  const setupHint = () => {
    out.innerHTML = '<section class="panel"><h2>音乐</h2>' +
      '<p class="muted intro">数据库里还没有「歌曲」表。请到 Supabase 控制台的 SQL Editor，打开并执行 <code>supabase/migrations/0006_songs.sql</code>，它会一次建好歌曲表、权限和存放音频的 bucket。做完后点下面的按钮。</p>' +
      '<p><button class="btn" data-retry>已执行，重试</button></p></section>';
    out.querySelector('[data-retry]').addEventListener('click', () => renderSongs(out));
  };

  const draw = () => {
    const cur = editing ? rows.find((r) => r.id === editing) : null;
    const val = (k, fallback) => esc(cur && cur[k] !== null && cur[k] !== undefined ? cur[k] : fallback);
    const checked = cur ? cur.is_visible !== false : true;

    out.innerHTML = '<section class="panel"><h2>音乐</h2>' +
      '<p class="muted intro">这里的歌曲会出现在网站左下角的悬浮播放器里。它们不需要重新生成网站，保存后刷新前台页面就能看到。访客打开网站时播放器是静音的，也不会自动播放，只有点了播放才会出声。</p>' +
      '<table class="table"><tr><th>歌名</th><th>歌手</th><th>试听</th><th>显示</th><th>排序</th><th>操作</th></tr>' +
      (rows.length ? rows.map((r) => '<tr>' +
        '<td>' + (r.cover_url ? '<img src="' + esc(r.cover_url) + '" alt="" style="width:30px;height:30px;object-fit:cover;border-radius:6px;vertical-align:middle;margin-right:6px">' : '') + esc(r.title) + '</td>' +
        '<td>' + esc(r.artist || '') + '</td>' +
        '<td>' + (r.audio_url ? '<audio controls preload="none" src="' + esc(r.audio_url) + '" style="height:32px;max-width:190px"></audio>' : '') + '</td>' +
        '<td>' + (r.is_visible ? '显示' : '不显示') + '</td>' +
        '<td>' + esc(r.sort) + '</td>' +
        '<td><button class="btn" data-edit="' + esc(r.id) + '">编辑</button> <button class="btn danger" data-del="' + esc(r.id) + '">删除</button></td>' +
        '</tr>').join('') : '<tr><td class="muted" colspan="6">还没有歌曲，在下面添加第一首。</td></tr>') +
      '</table>' +
      '<h3>' + (cur ? '编辑歌曲' : '添加歌曲') + '</h3>' +
      '<form data-song-form class="form-grid">' +
        '<label class="field"><span>歌名 <b class="req">必填</b></span><input name="title" required value="' + val('title', '') + '" placeholder="例如：海的那边是什么"></label>' +
        '<label class="field"><span>歌手</span><input name="artist" value="' + val('artist', '') + '" placeholder="可选，显示在歌名下面"></label>' +
        '<label class="field"><span>音频地址 <b class="req">必填</b></span><input name="audio_url" required value="' + val('audio_url', '') + '" placeholder="https://… 或 /assets/…"><small class="hint">可以直接粘贴音频链接；也可以先用下面的上传得到链接。</small></label>' +
        '<label class="field"><span>上传音频</span><input type="file" data-audio-file accept="' + ACCEPT + '"><small class="hint">支持 mp3 / m4a / aac / ogg / wav / flac / webm，最大 20MB。上传后会自动填进上面的音频地址，再点保存。</small></label>' +
        '<label class="field"><span>封面地址</span><input name="cover_url" value="' + val('cover_url', '') + '" placeholder="可选，方形图片网址"><small class="hint">不填的话播放器里显示一个音符唱片图标。</small></label>' +
        '<label class="field"><span>显示在播放器</span><input type="checkbox" name="is_visible" style="width:auto"' + (checked ? ' checked' : '') + '><small class="hint">取消勾选后，这首歌不会出现在访客的播放列表里。</small></label>' +
        '<label class="field"><span>排序</span><input type="number" name="sort" value="' + val('sort', 0) + '"><small class="hint">数字越小越靠前。</small></label>' +
        '<div class="form-actions"><button class="btn" type="submit">' + (cur ? '保存修改' : '添加歌曲') + '</button> ' +
          '<button class="btn" type="button" data-upload-audio>上传音频</button> ' +
          (cur ? '<button class="btn" type="button" data-cancel>取消编辑</button>' : '') +
        '</div>' +
      '</form></section>';

    const form = out.querySelector('[data-song-form]');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (busy) return;
      const fd = new FormData(e.target);
      const payload = {
        title: String(fd.get('title') || '').trim(),
        artist: String(fd.get('artist') || '').trim(),
        audio_url: String(fd.get('audio_url') || '').trim(),
        cover_url: String(fd.get('cover_url') || '').trim() || null,
        is_visible: fd.has('is_visible'),
        sort: Number(fd.get('sort') || 0),
      };
      if (!payload.title) return toast('请填写歌名', 'err');
      if (!payload.audio_url) return toast('请填写音频地址，或先上传音频', 'err');
      busy = true;
      const q = editing
        ? supabase.from('songs').update(payload).eq('id', editing)
        : supabase.from('songs').insert(payload);
      const { error } = await q;
      busy = false;
      toast(error ? '保存失败：' + error.message : editing ? '修改已保存' : '歌曲已添加', error ? 'err' : 'ok');
      if (!error) { editing = null; try { await load(); draw(); } catch (err) { fail(out, err); } }
    });

    out.querySelector('[data-upload-audio]').addEventListener('click', async () => {
      if (busy) return;
      const file = out.querySelector('[data-audio-file]').files[0];
      if (!file) return toast('先选择一个音频文件', 'err');
      const ext = (file.name.split('.').pop() || '').toLowerCase();
      let mime = file.type && MIME_EXT[file.type] ? file.type : EXT_MIME[ext];
      if (!mime) return toast('只支持 mp3 / m4a / aac / ogg / wav / flac / webm 音频', 'err');
      if (file.size > MAX_SIZE) return toast('音频太大了，请压到 20MB 以内', 'err');
      busy = true;
      const button = out.querySelector('[data-upload-audio]');
      button.disabled = true; button.textContent = '上传中…';
      const safeName = file.name.replace(/[^\w.\-]/g, '_');
      const path = Date.now() + '-' + safeName;
      const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: mime, upsert: false });
      busy = false;
      button.disabled = false; button.textContent = '上传音频';
      if (error) return toast('上传失败：' + error.message, 'err');
      const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
      out.querySelector('[data-song-form] input[name="audio_url"]').value = data.publicUrl;
      toast('音频已上传，并填进了音频地址；最后点「' + (editing ? '保存修改' : '添加歌曲') + '」', 'ok');
    });

    out.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => {
      editing = b.dataset.edit; draw();
      const formEl = out.querySelector('[data-song-form]');
      if (formEl) formEl.scrollIntoView({ block: 'nearest' });
    }));
    out.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      if (!(await confirmDialog('删除后不可恢复，确认删除这首歌曲吗？'))) return;
      const { error } = await supabase.from('songs').delete().eq('id', b.dataset.del);
      toast(error ? '删除失败：' + error.message : '已删除', error ? 'err' : 'ok');
      if (!error) { if (editing === b.dataset.del) editing = null; try { await load(); draw(); } catch (err) { fail(out, err); } }
    }));
    const cancel = out.querySelector('[data-cancel]');
    if (cancel) cancel.addEventListener('click', () => { editing = null; draw(); });
  };

  loading(out);
  try {
    await load();
    draw();
  } catch (e) {
    if (missingTable(e)) setupHint(); else fail(out, e);
  }
}

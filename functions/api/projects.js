import { jsonResponse, verifySession } from '../_lib/auth.js';
import { commitFileToGitHub, deleteUnusedUploadsFromGitHub } from '../_lib/github.js';

function collectReferencedPaths(data) {
  const refs = new Set();
  const add = (p) => {
    if (!p || typeof p !== 'string') return;
    const clean = p.trim().replace(/^\/+/, '');
    if (clean) refs.add(clean);
  };

  for (const proj of data.projects || []) {
    add(proj.thumbnail);
    add(proj.floorplan);
    for (const fl of proj.floors || []) {
      add(fl.image);
    }
    for (const room of proj.rooms || []) {
      add(room.panorama);
    }
  }
  return refs;
}

export async function onRequestPost({ request, env }) {
  const authenticated = await verifySession(request, env);
  if (!authenticated) {
    return jsonResponse({ error: 'Sesi habis atau belum login.' }, 401);
  }

  let data;
  try {
    data = await request.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON' }, 400);
  }

  const jsonStr = JSON.stringify(data, null, 2);
  const bytes = new TextEncoder().encode(jsonStr);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  const base64Content = btoa(binary);

  try {
    await commitFileToGitHub(
      env,
      'data/projects.json',
      base64Content,
      'Update projects.json via Admin Panel VR'
    );

    const refs = collectReferencedPaths(data);
    const deletedCount = await deleteUnusedUploadsFromGitHub(env, refs);

    const extra = deletedCount > 0 ? ` (${deletedCount} file lama tidak terpakai dihapus)` : '';
    return jsonResponse({
      ok: true,
      deletedCount,
      message: `Berhasil disimpan ke GitHub!${extra}`,
    });
  } catch (err) {
    return jsonResponse({ error: err.message }, 500);
  }
}

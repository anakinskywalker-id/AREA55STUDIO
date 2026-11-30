export async function commitFileToGitHub(env, repoPath, base64Content, commitMessage) {
  const token = String(env.GITHUB_TOKEN || '').trim();
  const owner = String(env.GITHUB_OWNER || '').trim();
  const repo = String(env.GITHUB_REPO || '')
    .trim()
    .replace(/^https?:\/\/github\.com\/[^/]+\//i, '')
    .replace(/\.git$/i, '')
    .replace(/\/+$/, '');
  const branch = String(env.GITHUB_BRANCH || 'main').trim();

  if (!token || !owner || !repo) {
    throw new Error(
      'Environment variable GITHUB_TOKEN, GITHUB_OWNER, atau GITHUB_REPO belum diset di Cloudflare.'
    );
  }

  const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${repoPath}`;
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Property-360-VR-Admin',
    'Content-Type': 'application/json',
  };

  // Check if file already exists to get its SHA
  let sha = undefined;
  const getRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, { headers });
  if (getRes.ok) {
    const existing = await getRes.json();
    sha = existing.sha;
  }

  const putRes = await fetch(apiUrl, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      message: commitMessage,
      content: base64Content,
      branch,
      ...(sha ? { sha } : {}),
    }),
  });

  if (!putRes.ok) {
    const errText = await putRes.text();
    throw new Error(`GitHub API error (${putRes.status}) [${owner}/${repo}@${branch}]: ${errText}`);
  }

  return await putRes.json();
}

export async function deleteUnusedUploadsFromGitHub(env, referencedPaths) {
  const token = String(env.GITHUB_TOKEN || '').trim();
  const owner = String(env.GITHUB_OWNER || '').trim();
  const repo = String(env.GITHUB_REPO || '')
    .trim()
    .replace(/^https?:\/\/github\.com\/[^/]+\//i, '')
    .replace(/\.git$/i, '')
    .replace(/\/+$/, '');
  const branch = String(env.GITHUB_BRANCH || 'main').trim();

  if (!token || !owner || !repo) return 0;

  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Property-360-VR-Admin',
    'Content-Type': 'application/json',
  };

  const treeUrl = `https://api.github.com/repos/${owner}/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`;
  const treeRes = await fetch(treeUrl, { headers });
  if (!treeRes.ok) return 0;

  const treeData = await treeRes.json();
  const unused = (treeData.tree || []).filter(
    (item) =>
      item.type === 'blob' &&
      item.path.startsWith('assets/uploads/') &&
      !referencedPaths.has(item.path)
  );

  let deleted = 0;
  for (const item of unused) {
    const delUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${item.path}`;
    const delRes = await fetch(delUrl, {
      method: 'DELETE',
      headers,
      body: JSON.stringify({
        message: `Hapus file tidak terpakai: ${item.path}`,
        sha: item.sha,
        branch,
      }),
    });
    if (delRes.ok) deleted++;
  }
  return deleted;
}

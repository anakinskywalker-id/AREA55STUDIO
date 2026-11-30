import { onRequestPost as loginPost } from './functions/api/login.js';
import { onRequestPost as logoutPost } from './functions/api/logout.js';
import { onRequestGet as authCheckGet } from './functions/api/auth-check.js';
import { onRequestPost as projectsPost } from './functions/api/projects.js';
import { onRequestPost as uploadPost } from './functions/api/upload.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method.toUpperCase();

    if (pathname === '/api/login' && method === 'POST') {
      return loginPost({ request, env });
    }
    if (pathname === '/api/logout' && method === 'POST') {
      return logoutPost({ request, env });
    }
    if (pathname === '/api/auth-check' && method === 'GET') {
      return authCheckGet({ request, env });
    }
    if (pathname === '/api/projects' && method === 'POST') {
      return projectsPost({ request, env });
    }
    if (pathname === '/api/upload' && method === 'POST') {
      return uploadPost({ request, env });
    }

    if (pathname.startsWith('/p/')) {
      const slug = pathname.slice(3).replace(/\/+$/, '');
      return Response.redirect(`${url.origin}/viewer.html?p=${encodeURIComponent(slug)}`, 302);
    }

    return env.ASSETS.fetch(request);
  },
};

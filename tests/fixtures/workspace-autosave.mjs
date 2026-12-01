export function installFixture() {
    const originalFetch = window.fetch.bind(window);
    const households = { a: { id: 'a', name: 'Hộ A' }, b: { id: 'b', name: 'Hộ B' } };
    window.fetch = async (input, init) => {
        const url = new URL(input, location.href);
        if (!url.pathname.startsWith('/v1/')) return originalFetch(input, init);
        const reply = (data) => Response.json(data);
        if (url.pathname === '/v1/households') {
            return reply({ items: Object.values(households), total: 2 });
        }
        const match = /^\/v1\/households\/([ab])(?:\/(\w+))?$/.exec(url.pathname);
        if (match) {
            const [, id, section] = match;
            if (section === 'ceremony') return reply({ rev: 0 });
            if (section) return reply({ items: [] });
            if (init?.method === 'PATCH') {
                const patch = JSON.parse(init.body);
                await new Promise((resolve) => setTimeout(resolve, 100));
                Object.assign(households[id], patch);
            }
            return reply(households[id]);
        }
        return reply({ items: [] });
    };
}

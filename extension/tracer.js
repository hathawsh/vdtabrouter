// Extract the ID from extension://.../tracer.html?id=NNNN
const params = new URLSearchParams(window.location.search);
const id = params.get('id');

if (id) {
    document.title = `Routing: ${id}`;
}

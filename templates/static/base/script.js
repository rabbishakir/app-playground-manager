document.getElementById('hello').addEventListener('click', () => {
  document.getElementById('out').textContent = 'Hello from @@APP_NAME@@ at ' + new Date().toLocaleTimeString();
});

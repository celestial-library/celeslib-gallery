const http = require('http');

const req = http.request({
  hostname: 'localhost',
  port: 4321,
  path: '/api/novels/vote',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json'
  }
}, res => {
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => console.log('Status:', res.statusCode, 'Body:', data));
});

req.on('error', e => console.error(e));
req.write(JSON.stringify({ novel_id: 'test-id' }));
req.end();

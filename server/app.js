const express = require('express');
const fs = require('fs');
const app = express();

const LOG_FILE = 'log.csv';
const HEADER = 'Agent,Time,Method,Resource,Version,Status\n';
const MAX_LINES = 20; 

const fileName = (n) => (n === 0 ? LOG_FILE : `log${n}.csv`);

const readFile = (f) =>
    new Promise((resolve) => fs.readFile(f, 'utf8', (err, data) => resolve(err ? null : data)));
const appendFile = (f, data) =>
    new Promise((resolve, reject) => fs.appendFile(f, data, (err) => (err ? reject(err) : resolve())));
const rename = (from, to) =>
    new Promise((resolve) => fs.rename(from, to, () => resolve()));
const exists = (f) => new Promise((resolve) => fs.access(f, (err) => resolve(!err)));        

async function rotate() {
    let highest = 0;
    while (await exists(fileName(highest + 1))) highest++;
    for (let i = highest; i >= 0; i--){
        await rename(fileName(i), fileName(i + 1));
    }
    }

    let queue = Promise.resolve();

    function writeLog(line) {
        queue = queue
        .then(async () => {
            let content = await readFile(LOG_FILE);
            if (content === null || content === '') {
                await appendFile(LOG_FILE, HEADER);
                content = HEADER;
            }
            const lineCount = content.split('\n').filter(Boolean).length;
            if (lineCount >= MAX_LINES) {
                await rotate();
                await appendFile(LOG_FILE, HEADER);
            }
            await appendFile(LOG_FILE, line);
        })
        .catch((err) => console.error('Log write failed:', err));
    }
app.use((req, res, next) => {
// write your logging code here
res.on('finish', () => {
    const agent = (req.get('User-Agent') || '').replace(/,/g, '');
    const time = new Date().toISOString();
    const resource = req.originalUrl.replace(/,/g, '%2C');
    const version = `HTTP/${req.httpVersion}`;
    const row = [agent, time, req.method, resource, version, res.statusCode].join(',');
    console.log(row);
    writeLog(row + '\n');
});
next();
});

app.get('/', (req, res) => {
// write your code to respond "ok" here
res.status(200).send('ok');
});

app.get('/logs', async (req, res) => {
// write your code to return a json object containing the log data here
await queue;
const content = await readFile(LOG_FILE);
if (!content) return res.json([]);

const [headerLine, ...rows] = content.split('\n').filter(Boolean);
const headers = headerLine.split(',');
const logs = rows.map((row) => {
    const values = row.split(',');
    return headers.reduce((obj, h, i) => {
        obj[h] = values[i];
    return obj;
}, {});
});
res.json(logs);
});

app.use((req, res) => {
    res.status(404).send('Not found');
});

module.exports = app;

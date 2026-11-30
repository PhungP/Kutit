#!/usr/bin/env node
// Writes app/img/vinyl.svg (the record behind the Gallery skin). Plain vector shapes, no images or scripts.
const fs = require('fs'), path = require('path'), out = path.join(__dirname, '..', 'app', 'img');
const P = (a, r) => [500 + r * Math.cos(a * Math.PI / 180), 500 + r * Math.sin(a * Math.PI / 180)].map(v => v.toFixed(1)).join(' ');
const wedge = (a0, a1, r0, r1) => '<path d="M' + P(a0, r0) + ' L' + P(a0, r1) + ' A' + r1 + ' ' + r1 + ' 0 0 1 ' + P(a1, r1) + ' L' + P(a1, r0) + ' A' + r0 + ' ' + r0 + ' 0 0 0 ' + P(a0, r0) + 'Z" fill="url(#sh)"/>';
function disc() {
  let g = ''; for (let r = 150, i = 0; r <= 478; r += 8, i++) g += '<circle cx="500" cy="500" r="' + r + '" fill="none" stroke="#fff" stroke-opacity="' + (i % 4 === 0 ? 0.15 : 0.07) + '" stroke-width="' + (i % 4 === 0 ? 2 : 3) + '"/>';
  return '<defs><radialGradient id="sh" cx="500" cy="500" r="490" gradientUnits="userSpaceOnUse"><stop offset=".25" stop-color="#fff" stop-opacity="0"/><stop offset=".6" stop-color="#fff" stop-opacity=".1"/><stop offset="1" stop-color="#fff" stop-opacity=".05"/></radialGradient>' +
    '<radialGradient id="warm" cx="720" cy="260" r="330" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#e29a3e" stop-opacity=".3"/><stop offset="1" stop-color="#e29a3e" stop-opacity="0"/></radialGradient></defs>' +
    '<circle cx="500" cy="500" r="492" fill="#19191d" stroke="#2c2c33" stroke-width="6"/>' + g + wedge(-75, -25, 130, 485) + wedge(105, 155, 130, 485) + '<circle cx="500" cy="500" r="490" fill="url(#warm)"/>' +
    '<circle cx="500" cy="500" r="120" fill="#22222b"/><circle cx="500" cy="500" r="96" fill="none" stroke="#7c5cff" stroke-opacity=".6" stroke-width="3"/><circle cx="500" cy="500" r="10" fill="#050506"/>';
}
const wrap = body => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000">' + body + '</svg>';
fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, 'vinyl.svg'), wrap(disc())); 
console.log(fs.statSync(path.join(out, 'vinyl.svg')).size + ' bytes');

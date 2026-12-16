// Barreira adicional para os testes Node de H5.A: nega Socket.connect e fetch; não substitui um sandbox geral de rede.
// CommonJS preload: require é necessário para instalar a barreira antes do código testado.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const net = require('node:net');
net.Socket.prototype.connect = function () { throw new Error('H5A: acesso à rede bloqueado'); };
globalThis.fetch = async () => { throw new Error('H5A: fetch de rede bloqueado'); };

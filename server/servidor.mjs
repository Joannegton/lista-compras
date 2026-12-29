// API da lista compartilhada: um único documento JSON em disco, com revisão para
// detectar escrita concorrente. Sem dependências; validação espelha src/data/armazenamento.ts.
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, renameSync, writeFileSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';

const PORTA = Number(process.env.PORTA ?? 8081);
const ARQUIVO = process.env.LISTA_ARQUIVO ?? '/dados/lista.json';
const TOKEN = process.env.LISTA_TOKEN ?? '';
const CORPO_MAX = 128 * 1024;

const SEMENTE = [
  '2 pacotes de bisnaguinha','1 pacote de pão de forma','1 pacote de torradas',
  '1 pacote pequeno de leite em pó','300g de granola','5 pacotes de biscoitos variados',
  '10 barrinhas de cereal','2 pacotes de cookies','2 bolos industrializados',
  '3 barras de chocolate','1 pacote de salgadinhos','Paçoca',
  '500g de amendoim e castanhas','200g de frutas secas','Uvas-passas',
  '5 a 8 frutas (maçã, banana, laranja)','1 pacote de salame industrializado lacrado',
  '1 pacote pequeno de frios industrializados','1 patê lacrado',
  '1 galão de água de 5L por pessoa','1 copo térmico ou plástico',
  '1 garrafa para abastecer no ponto de hidratação','Whey protein','Maltodextrina','Carbo gel',
].map((nome, i) => ({ id: `rave-${String(i + 1).padStart(2, '0')}`, nome, unidade: 'un',
  quantidadeMil: 1000, precoCentavos: null, noCarrinho: false }));

function validarLista(dado) {
  if (!dado || typeof dado !== 'object' || Array.isArray(dado) || dado.versao !== 1) return null;
  if (!Array.isArray(dado.itens) || dado.itens.length > 300) return null;
  const ids = new Set(); const itens = [];
  for (const item of dado.itens) {
    if (!item || typeof item !== 'object') return null;
    const { id, nome, unidade, quantidadeMil, precoCentavos, noCarrinho } = item;
    if (typeof id !== 'string' || !id || id.length > 64 || ids.has(id)) return null;
    if (typeof nome !== 'string') return null;
    const limpo = nome.replace(/[\t\n\v\f\r]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!limpo || [...limpo].length > 60) return null;
    if (unidade !== 'un' && unidade !== 'kg') return null;
    if (!Number.isInteger(quantidadeMil) || quantidadeMil <= 0 || quantidadeMil > 9999000) return null;
    if (unidade === 'un' && quantidadeMil % 1000 !== 0) return null;
    if (precoCentavos !== null && (!Number.isInteger(precoCentavos) || precoCentavos < 0 || precoCentavos > 9999999)) return null;
    if (typeof noCarrinho !== 'boolean') return null;
    ids.add(id);
    itens.push({ id, nome: limpo, unidade, quantidadeMil, precoCentavos, noCarrinho });
  }
  return { versao: 1, itens };
}

function carregar() {
  if (existsSync(ARQUIVO)) {
    try {
      const dado = JSON.parse(readFileSync(ARQUIVO, 'utf8'));
      const lista = validarLista(dado.lista);
      if (lista && Number.isInteger(dado.revisao) && dado.revisao >= 0) return { revisao: dado.revisao, lista };
    } catch { /* arquivo ilegível: começa da semente, sem apagar o original */ }
    renameSync(ARQUIVO, `${ARQUIVO}.invalido-${Date.now()}`);
  }
  const inicial = { revisao: 1, lista: { versao: 1, itens: SEMENTE } };
  gravar(inicial);
  return inicial;
}
function gravar(estado) {
  mkdirSync(dirname(ARQUIVO), { recursive: true });
  const tmp = `${ARQUIVO}.tmp`;
  writeFileSync(tmp, JSON.stringify(estado));
  renameSync(tmp, ARQUIVO);
}

let estado = carregar();

function responder(res, status, corpo) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(corpo));
}

createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://interno');
  if (url.pathname !== '/api/lista') return responder(res, 404, { erro: 'nao-encontrado' });
  if (TOKEN && req.headers['x-lista-token'] !== TOKEN) return responder(res, 401, { erro: 'sem-chave' });
  if (req.method === 'GET') return responder(res, 200, estado);
  if (req.method !== 'PUT') return responder(res, 405, { erro: 'metodo' });
  let corpo = ''; let grande = false;
  req.on('data', (parte) => { corpo += parte; if (corpo.length > CORPO_MAX) { grande = true; req.destroy(); } });
  req.on('end', () => {
    if (grande) return responder(res, 413, { erro: 'grande' });
    let dado; try { dado = JSON.parse(corpo); } catch { return responder(res, 400, { erro: 'json' }); }
    const lista = validarLista(dado?.lista);
    if (!lista || !Number.isInteger(dado?.revisaoBase)) return responder(res, 400, { erro: 'lista-invalida' });
    if (dado.revisaoBase !== estado.revisao) return responder(res, 409, estado);
    estado = { revisao: estado.revisao + 1, lista };
    try { gravar(estado); } catch { return responder(res, 500, { erro: 'gravar' }); }
    responder(res, 200, estado);
  });
}).listen(PORTA, () => console.log(`api da lista na porta ${PORTA}`));

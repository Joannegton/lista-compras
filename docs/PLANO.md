# Plano do app

## O que resolve

Montar a lista em casa e, no mercado, ir informando quantidade e preço, para chegar ao caixa sabendo quanto vai pagar.

## Fluxo de uso

1. **Em casa:** abro o app, digito "arroz" e Enter, "leite" e Enter. Se quiser, já informo a quantidade.
2. Se montei no computador, toco em **Enviar para o celular** e abro o link (ou colo o código) no celular.
3. **No mercado:** toco no item, informo quantidade e preço e confirmo. Ele vai para "No carrinho" e o total do rodapé muda na hora.
4. Peguei algo fora da lista: adiciono ali mesmo. Não achei: o item fica em "Falta pegar".
5. **No caixa:** o rodapé mostra o total. Se algum item do carrinho está sem preço, ele avisa quantos.
6. **Na próxima compra:** "Nova compra" mantém os nomes e limpa preços e marcações, ou começa do zero.

## Decisões

| Decisão | Motivo |
|---|---|
| Sem backend: dados no `localStorage` | Sem login, uma API pública deixaria qualquer um ler ou gravar. Sem API, a VPS só entrega arquivos |
| Uma lista ativa por aparelho | É o uso descrito; várias listas ficam para depois |
| Envio entre aparelhos por link, com a lista depois do `#` | O navegador não envia essa parte ao servidor: a lista não passa pela VPS |
| Também aceitar código colado | No iPhone, o app instalado e o Safari têm armazenamentos separados, e o link abre no Safari |
| PWA que abre sem internet | Sinal ruim dentro do mercado |

**Limites aceitos:** o envio é uma cópia, não sincronização. Limpar os dados do navegador apaga a lista. Quem receber o link vê a lista.

## Dados

```ts
type Item = {
  id: string;
  nome: string;                  // 1 a 60 caracteres
  unidade: 'un' | 'kg';
  quantidadeMil: number;         // milésimos: 2 un = 2000; 1,250 kg = 1250
  precoCentavos: number | null;  // preço de 1 un ou de 1 kg; null = ainda não informado
  noCarrinho: boolean;
};
type Lista = { versao: 1; itens: Item[] }; // até 300 itens
```

`subtotal = arredondar(precoCentavos × quantidadeMil ÷ 1000)`, meio para cima. Total = soma dos subtotais dos itens no carrinho com preço.

## Fases

Cada fase é uma rodada dos agentes (fluxo no `CLAUDE.md`) e termina utilizável.

### Fase 0: fundação (concluída)

Repositório, agentes, build, testes de segurança, imagem Docker e documentação.

### Fase 1: regras de cálculo (`src/domain/`) (concluída)

1. `dinheiro.ts`: ler "12,99", "12.99" e "12"; formatar "R$ 12,99".
2. `quantidade.ts`: ler "2" e "1,250"; unidade `un` só aceita inteiro.
3. `lista.ts`: adicionar, editar, remover, pôr e tirar do carrinho, resumo (total, itens sem preço, itens faltando), nova compra. Funções puras que devolvem uma lista nova.

**Aceite**
- [x] 3 un × R$ 4,99 = R$ 14,97
- [x] 1,250 kg × R$ 39,90 = R$ 49,88 (49,875 arredondado)
- [x] R$ 0,10 + R$ 0,20 = R$ 0,30 exatos
- [x] Texto inválido, negativo, quantidade zero, preço acima de R$ 99.999,99 e quantidade acima de 9.999 são recusados
- [x] Item no carrinho sem preço fica fora do total e é contado no aviso

Agentes: dev, revisor.

### Fase 2: telas e armazenamento (`src/data/`, `src/ui/`) (concluída)

1. `armazenamento.ts`: salvar a cada mudança e validar ao ler. Dado inválido não derruba o app: a cópia vai para outra chave e a tela avisa.
2. Aba **Em casa**: campo de nome com Enter, lista, editar e remover com desfazer.
3. Aba **No mercado**: "Falta pegar" e "No carrinho", edição de quantidade e preço com teclado decimal, rodapé fixo com o total.
4. "Nova compra", com confirmação dentro da página.

**Aceite**
- [x] O fluxo de uso funciona do passo 1 ao 6, menos o 2
- [x] Recarregar a página não perde nada; armazenamento cheio ou bloqueado mostra aviso
- [x] Usável em 360 px de largura, toque de 44 px ou mais, tema claro e escuro
- [x] Um nome como `<img src=x onerror=alert(1)>` aparece como texto

Agentes: dev, revisor e seguranca.

### Fase 3: enviar para o celular (concluída)

1. Exportar como link `#l=...` e como código para copiar.
2. Importar pelos dois caminhos, com prévia e escolha entre juntar, substituir ou cancelar.
3. Limpar o `#` da barra de endereço depois de ler.

**Aceite**
- [x] A lista chega igual ao outro aparelho, com acentos
- [x] Conteúdo acima de 64 KB, malformado ou de versão desconhecida não altera a lista atual; campos extras são descartados
- [x] Nada é importado sem confirmação
- [x] A lista não aparece em nenhuma requisição ao servidor

Agentes: dev, revisor e seguranca.

### Fase 4: instalar e usar sem internet (concluída)

1. Manifesto, ícones (com PNG para iPhone) e service worker só com os arquivos do app.
2. Pedir armazenamento persistente (`navigator.storage.persist()`).
3. Aviso de versão nova, sem recarregar no meio de uma digitação.

**Aceite**
- [x] Depois da primeira visita, abre em modo avião com a lista
- [x] Uma versão publicada substitui a antiga e apaga o cache dela

Agentes: dev, revisor e seguranca.

### Fase 5: publicar

1. Revisão completa do agente seguranca. (feita em 26/12/2026, sem achado pendente que impeça publicar)
2. Seguir `docs/DEPLOY.md`.

**Aceite**
- [ ] HTTPS válido e conferência de `docs/DEPLOY.md` sem divergência
- [ ] Uma compra real feita com o app

## Depois, se fizer falta

Orçamento com alerta, histórico de preços, várias listas, categorias por corredor, leitura de código de barras. Sincronização em tempo real exige backend e autenticação: muda o modelo de segurança inteiro.

# BRstats

**Brasileirão Série A, rodada a rodada.**

Dashboard do Campeonato Brasileiro Série A feito em **HTML, CSS e JavaScript puro** (sem frameworks), com dados reais e atualização automática.

## Como executar

Não precisa instalar nem compilar nada.

- **Opção 1:** dê dois cliques em `index.html`.
- **Opção 2 (recomendada):** sirva a pasta com qualquer servidor estático, por exemplo:
  ```bash
  npx http-server -c-1 .
  # ou
  python -m http.server 8000
  ```
  e acesse `http://localhost:8080` (ou `:8000`).

É preciso estar conectado à internet: os dados vêm da API da ESPN, o Chart.js vem do jsDelivr e as fontes vêm do Google Fonts.

## Funcionalidades

| Aba | Conteúdo |
|---|---|
| **Visão geral** | Temporada, rodada atual, progresso, jogos realizados, gols, média, vitórias de mandantes e visitantes, empates, distribuição dos resultados, jogos ao vivo, próximas partidas, últimos resultados, topo da tabela e corrida pelo título |
| **Classificação** | Tabela completa (P, J, V, E, D, GP, GC, SG, %, últimos 5) com zonas G4 / G5–G6 / Z4, recortes Geral, Mandante e Visitante, e critérios de desempate |
| **Partidas** | Todos os 380 jogos com filtros por rodada (com setas), clube e status, separados em ao vivo, próximos, adiados e finalizados. Ao clicar num jogo, abre um modal com placar, gols, data, horário, estádio, cidade, transmissão, público, arbitragem, cartões, estatísticas da partida e histórico de confrontos |
| **Estatísticas** | Gols (total, por partida, por rodada), cartões, pênaltis convertidos, gráficos por rodada, destaques (ataque, defesa, vitórias, derrotas, aproveitamento, mandante, visitante) e rankings |
| **Comparador** | Dois clubes lado a lado: posição, pontos, V/E/D, gols, saldo, aproveitamento, cartões, últimos 5 jogos, desempenho em casa e fora, pontos por rodada e confronto direto (temporada atual e anterior) |
| **Desempenho** | Até 3 clubes: evolução da posição (com faixas G4/Z4) e da pontuação, sequência atual, maiores séries, melhor e pior posição, e todos os resultados em ordem |

Também inclui: seletor de temporada (2021 até a atual), tema claro (padrão) e escuro, layout responsivo, navegação por teclado nas abas, preferências salvas no `localStorage` (aba, temporada, filtros, clubes do comparador e do desempenho, tema) e cliques que levam de um clube a qualquer ranking ou tabela da aba Desempenho.

## Visual

Estilo de **Matheus Mongarde** ([ZapFlow OS](https://github.com/matheusmongarde/zapflow), licença MIT, ver `assets/css/LICENSE-ZapFlow.txt`): base preta, branca e cinza, menu lateral flutuante, cartões muito arredondados, fonte Plus Jakarta Sans e um único acento coral para progresso e jogos ao vivo. Ícones do [Lucide](https://lucide.dev) (ISC, ver `assets/img/LICENSE-lucide.txt`). Capturas em `docs/redesign/`.

## Marca

O símbolo é um "B" montado com as linhas de uma tabela: três linhas inteiras e duas divididas em mandante e visitante. A barra coral é o jogo ao vivo. O nome se escreve **BRstats**, com "BR" em peso 800 e "stats" em peso 500, na Plus Jakarta Sans.

- `assets/img/marca/`: símbolo e logos (horizontal e vertical) em SVG. O sufixo diz onde usar: `claro` e `escuro` para fundos claros e escuros, `preto` e `branco` para impressão em uma cor.
- `assets/img/favicon.svg`, `apple-touch-icon.png` e `compartilhamento.png`: ícone da aba, ícone do celular e prévia do link.
- Sobre coral, o texto é sempre preto (`#111318`). Branco sobre coral não tem contraste suficiente para texto pequeno.

## Dados

**Fonte:** API pública da ESPN (`site.api.espn.com`), sem chave de acesso.

- `scoreboard?dates=AAAA`: todos os jogos da temporada (placar, status, estádio, cartões, gols)
- `standings?season=AAAA`: usada apenas para ler punições de pontos
- `summary?event=ID`: detalhes de uma partida (estatísticas, árbitro, público, confrontos)

**Confiabilidade**
- A classificação é **calculada a partir dos resultados**, com os critérios da CBF: pontos, vitórias, saldo, gols pró, confronto direto (empate entre dois clubes), menos vermelhos e menos amarelos. Na validação, ela ficou idêntica à classificação oficial da ESPN em todas as temporadas de 2022 a 2026.
- **Rodadas:** a ESPN não informa o número da rodada. Ele é reconstruído pela ordem dos IDs dos eventos, que seguem a tabela da CBF em blocos de 10 jogos. Um bloco só é aceito se tiver 20 clubes distintos. Em 2021–2026, isso gerou exatamente 38 rodadas, e cada confronto do turno corresponde ao do returno (190/190). Jogos adiados e remarcados herdam a rodada original. Se a validação falhar em alguma temporada futura, o sistema usa uma estimativa por data e a interface avisa.
- Quando a fonte não traz um dado (transmissão, árbitro, público, estatísticas), a interface mostra **"Indisponível"**. Nada é inventado.
- Um jogo que a fonte ainda marca como "em andamento" mais de 6 horas após o início (falha de atualização da ESPN) é exibido como **"Encerrado\*"**, com o último placar e um aviso.
- A ESPN informa só os pênaltis **convertidos**. Os perdidos não aparecem.

**Atualização e cache**
- A temporada é guardada no `localStorage` já normalizada (~220 KB). O cache vale 1 min se há jogo ao vivo, 5 min se a temporada está em andamento e 7 dias se ela já terminou.
- Atualização automática: a cada 1 min com jogo ao vivo, a cada 5 min com jogos pendentes e 1 min depois de uma falha. Fica pausada com a aba do navegador oculta e volta quando a conexão retorna.
- O topo da tela mostra o horário da última atualização (passe o mouse para ver os detalhes). O botão ↻ força a atualização.
- Se a conexão falhar e houver cache, os dados salvos são exibidos com um aviso e um botão "Tentar novamente". Sem cache, aparece uma mensagem de erro. Toda requisição tem limite de 15 s, então a tela nunca fica carregando para sempre.

## Estrutura

```text
brasileirao-dashboard/
├── index.html
├── assets/
│   ├── css/
│   │   ├── style.css          # tokens de tema, componentes, animações
│   │   └── responsive.css     # tablets e celulares
│   ├── js/
│   │   ├── utils.js           # formatação pt-BR, preferências, modal, toasts, gráficos
│   │   ├── api.js             # ÚNICO ponto de contato com a fonte + cache + normalização
│   │   ├── dados.js           # modelo: rodadas, classificação, desempate, evolução, totais
│   │   ├── classificacao.js   # aba Classificação
│   │   ├── partidas.js        # aba Partidas + cartão e modal de partida
│   │   ├── estatisticas.js    # aba Estatísticas
│   │   ├── comparador.js      # aba Comparador
│   │   ├── desempenho.js      # aba Desempenho
│   │   ├── visao-geral.js     # aba Visão geral
│   │   └── script.js          # controlador: abas, carregamento, atualização, erros, tema
│   └── img/
│       ├── favicon.svg
│       ├── apple-touch-icon.png
│       ├── compartilhamento.png  # prévia do link
│       └── marca/                # símbolo e logos em SVG
└── README.md
```

Em relação à estrutura sugerida, foram acrescentados `utils.js`, `dados.js`, `desempenho.js` e `visao-geral.js`, para que cada aba e cada responsabilidade tenham um arquivo próprio.

## Como trocar a fonte de dados

Toda a interface usa apenas o **formato normalizado** descrito no topo de `assets/js/api.js` (`Season`, `Team`, `Match`). Para usar outra API (API-Football, football-data.org etc.):

1. Crie um adaptador com os métodos `season(year)` e `match(id)` que devolvam esse formato.
2. Aponte `ACTIVE_ADAPTER` para ele.

Se a nova fonte já informar a rodada, basta preencher `round` em cada partida: o modelo usa esse valor diretamente.

## Observações

- A ESPN bloqueia navegadores automatizados (user-agent `HeadlessChrome`). Em navegadores comuns a API responde normalmente com CORS liberado.
- Painel independente, sem vínculo com a CBF, a ESPN ou os clubes. Os escudos são servidos pela CDN da ESPN.

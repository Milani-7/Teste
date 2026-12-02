# O Peso do Tempo

**Uma civilização que conhece a própria expectativa de vida.**

Simulação social interativa, baseada em agentes, que roda inteiramente no navegador. Todas as pessoas, ao completarem 18 anos, recebem a idade exata em que vão morrer. A informação é individual, privada, impossível de alterar e sempre correta. Ninguém escreveu a história de antemão: casamentos, crises, leis, partidos, religiões e os personagens do documentário surgem das decisões de 100.000 pessoas simuladas.

## Como usar

- **Sem instalar nada:** abra `dist/o-peso-do-tempo.html` com um duplo clique. É um arquivo único, funciona offline e roda a simulação num Web Worker.
- **Versão de desenvolvimento:** `python3 -m http.server 8765` (ou `npm start`) e acesse `http://localhost:8765`.

Clique em **Nova civilização**, escolha a semente, o tamanho da população e os parâmetros, e avance o tempo (+1, +5, +10 ou +50 anos, ou ▶ para avançar sem parar; a barra de espaço pausa e retoma).

| Aba | O que mostra |
|---|---|
| Painel | 14 indicadores com tendência e 17 gráficos: população, natalidade/mortalidade, pirâmide etária, distribuição das mortes previstas, PIB, desigualdade, desemprego, previdência, fecundidade, casamentos e divórcios, saúde psicológica, religiões, orientações de vida, revelação pública, poupança e uma comparação por destino |
| Cidade | A civilização como uma cidade animada em pixel art. Cerca de 200 moradores reais, em famílias inteiras, vivem o dia a dia: trabalho, escola, templo, casamentos, nascimentos, a revelação aos 18 anos e a morte na data prevista. Os prédios refletem os indicadores: casas vazias, torres que crescem com o PIB, desempregados na praça, protestos, novos templos, seguradora fechada, cemitério. Nas laterais ficam os indicadores, os gráficos e as notícias do bairro |
| Linha do tempo | Eventos históricos com os dados que os dispararam e a regra correspondente |
| Documentário | Episódios a cada 5 ou 10 anos, com cenas animadas, narração em português (voz do navegador ou legendas) e rótulos DADO / EVENTO / INTERPRETAÇÃO / HIPÓTESE |
| Indivíduos | Busca por nome, idade, idade de morte, orientação; perfil completo com personalidade, valores, economia, crenças, família e diário de vida |
| Famílias | Linhas de vida de famílias acompanhadas (avós até bisnetos), com o tempo restante já conhecido |
| Gerações | Comparação de coortes por década de nascimento |
| Instituições | Leis, parlamento, eleições, votações, movimentos, mercados financeiros e crenças |
| Experimentos | Replicação com várias sementes e grupo-controle (sem a revelação) |
| Metodologia | Todas as regras, os coeficientes, os parâmetros e as limitações |

Para guardar uma simulação, use **Salvar** (fica no navegador, em IndexedDB) ou **Carregar → Exportar** para gerar um arquivo `.ptsim`. A mesma semente com os mesmos parâmetros reproduz exatamente a mesma história, inclusive depois de salvar e carregar.

## Arquitetura

```
index.html, css/style.css
js/core/          núcleo da simulação (o mesmo código roda no navegador e no Node)
  rng.js          gerador determinístico xoshiro128** com semente
  data.js         nomes, profissões, religiões, orientações de vida, partidos
  lifetable.js    tábua Gompertz-Makeham: o "destino" sorteado ao nascer
  population.js   indivíduos em typed arrays (estrutura de arrays), com genealogia
  logs.js         diário de vida individual e linha do tempo de eventos
  agents.js       criação de pessoas, herança de traços e transmissão cultural
  psychology.js   revelação, orientações de vida, revelação pública, ansiedade e bem-estar
  family.js       amizades, formação de casais, divórcio, nascimentos
  economy.js      educação, trabalho, produção, consumo, crédito, seguros, previdência, heranças
  society.js      religião e novos movimentos, movimentos políticos, eleições, leis, migração, cultura
  metrics.js      indicadores anuais e coortes
  events.js       detectores de eventos por limiar
  narrator.js     roteiro do documentário, gerado a partir dos dados
  simulation.js   criação da civilização (ano 0) e passo anual
  citytrack.js    acompanha ~200 moradores reais para a cidade animada (sem consumir o acaso)
js/worker.js      Web Worker que executa a simulação
js/ui/            painel, gráficos em canvas, documentário, persistência, metodologia
js/city/          cidade em pixel art (renderizador e painel com indicadores)
tools/build.js    gera o arquivo único dist/o-peso-do-tempo.html
tests/            testes do núcleo, ponta a ponta (Playwright), replicação e execução em linha de comando
```

Não há dependências em tempo de execução nem APIs pagas. A narração por voz usa a Web Speech API do navegador quando existe uma voz em português.

## Testes

```bash
node tests/test-core.js 20000 40      # reprodutibilidade, salvar/carregar, invariantes do destino, placebo do controle
node tests/test-core.js 100000 100    # o mesmo com 100 mil pessoas por 100 anos (~340 ms por ano no Node)
node tests/replicate.js 20000 80 a,b,c   # tratamento vs. controle em várias sementes
node tests/e2e.js [url]               # navegador real: todas as abas, salvar/carregar, experimento, celular
node tests/run-headless.js 50 100000  # roda e imprime indicadores e eventos
```

Invariantes verificados: a idade de morte nunca muda; todos morrem exatamente na idade prevista; todo adulto vivo conhece a própria data; a idade média de morte de cada coorte é estável; no controle ninguém recebe a data e a correlação de destinos entre cônjuges fica perto de zero; o narrador e as consultas não alteram a história.

No navegador (Chromium), 100.000 habitantes avançam 100 anos em cerca de 25 segundos.

## Integridade

- Os eventos só são registrados quando um indicador simulado cruza um limiar explícito, e cada um guarda os números que o dispararam.
- A narração separa **dados medidos**, **eventos gerados por regras**, **interpretações** e **hipóteses não testáveis**, e descreve associações como associações.
- As regras de comportamento são hipóteses do modelo e estão todas na aba Metodologia. Os parâmetros principais, como a influência da data nas decisões, a discriminação e o efeito médio da fé na ansiedade, podem ser alterados ao criar uma civilização. O efeito médio da fé começa em zero, ou seja, o modelo não supõe que pessoas religiosas sejam mais calmas.
- O **grupo-controle** usa as mesmas regras e as mesmas sementes, mas ninguém recebe a data. A diferença entre tratamento e controle é o efeito da revelação *dentro deste modelo*, e não uma previsão sobre o mundo real.

## Filme documentário (vídeo narrado)

Além do documentário interativo dentro da aplicação, o repositório gera **vídeos MP4 narrados** com os 100 anos de uma civilização. Todos os números vêm da simulação, e o fechamento compara a civilização com o grupo-controle.

### Filme da cidade (pixel art)

A cidade animada é o próprio palco. Os personagens narrados moram no bairro desde o início, e a câmera os destaca enquanto sua história é contada. O tempo corre rápido nos anos sem narração e desacelera nos anos com acontecimentos.

```bash
node tools/film/make-city-film.js script peso-do-tempo 100000 100 pasta/      # roteiro + quadros da cidade
TTS_SCALE=0.88 venv/bin/python tools/film/tts.py pasta/cues.json pt_BR-faber-medium.onnx pasta/audio
node tools/film/make-city-film.js schedule pasta/                               # agenda + narration.wav
cp pasta/cityfilm.json tools/film/
node tools/film/record.js http://localhost:8765/tools/film/cityfilm.html pasta/rec cityfilm.json
tools/film/make-video.sh pasta/rec/<arquivo>.webm <deslocamento> pasta/narration.wav <duração> o-peso-do-tempo-cidade.mp4
```

### Filme de gráficos

```bash
# 1. roteiro a partir de uma simulação real (tratamento + controle + replicação rápida)
node tools/film/make-script.js peso-do-tempo 100000 100 > film.json
# 2. narração com voz neural pt-BR (Piper, roda localmente)
python3 -m venv venv && venv/bin/pip install piper-tts
#    modelo: huggingface.co/rhasspy/piper-voices — pt/pt_BR/faber/medium (.onnx e .onnx.json)
venv/bin/python tools/film/tts.py film.json pt_BR-faber-medium.onnx audio/
cp audio/film.timed.json tools/film/
# 3. gravação da animação (1280×720) com o servidor local ativo em :8765
node tools/film/record.js http://localhost:8765/tools/film/film.html rec/
# 4. mixagem e codificação (ffmpeg): use o vídeo e o deslocamento indicados em rec/record.json
tools/film/make-video.sh rec/<arquivo>.webm <deslocamento> audio/narration.wav <duração> o-peso-do-tempo.mp4
```

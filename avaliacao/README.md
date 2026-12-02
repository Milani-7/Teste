# A Avaliação

**"Em cem anos, a humanidade será avaliada."**

Simulação e filme em pixel art isométrico. Mil pessoas, em quatro nações, recebem uma única mensagem de uma civilização extraterrestre. Ela não diz por quem a humanidade será avaliada, por quais critérios, nem o que acontece depois. O filme acompanha os 100 anos seguintes: crença e descrença, interpretações sobre o que será julgado, governos, eleições, guerras, cooperação internacional, uma nova fé, investimentos, ciência e o veredito final.

## Como funciona

- **Pessoas (`sim.js`)**: cerca de 1.000 agentes com nação, idade, profissão, religião, religiosidade, abertura, medo, nacionalismo, confiança no governo e otimismo. Cada pessoa tem um estado de crença (não acredita, indecisa ou acredita) e, quando acredita, uma interpretação do que será avaliado: **paz, ciência, fé, força ou natureza**.
- **Crença**: muda por influência dos conhecidos, do líder do país, da religião, de evidências e do cansaço do aviso (anos sem nenhuma prova nova). A convicção individual faz alguns resistirem mais.
- **Evidências emergentes**: a confirmação científica de que o sinal é artificial e o avistamento do objeto dependem do investimento acumulado em ciência. Quanto mais se investe, mais cedo acontecem.
- **Governos**: democracias elegem líderes a cada 6 anos; autocracias mudam por morte do líder, golpe ou revolução. O orçamento é dividido entre defesa, ciência, fé, natureza, cooperação e bem-estar, conforme o que pensam a população e o líder.
- **Guerras**: nascem da tensão entre países, que cresce com nacionalismo e gastos militares e cai com cooperação. Exigem apoio popular e deixam mortos, refugiados, ruínas e cansaço.
- **Conselho da Terra**: surge quando três nações sustentam gastos em cooperação. Constrói pontes, a Grande Antena, um pacto de desarmamento e a Arca do Conhecimento, e pode se desfazer.
- **A avaliação**: os pesos dos cinco critérios são **sorteados no início pela semente e ficam escondidos dos agentes**. No ano 100, a nota de cada critério é calculada com os dados do mundo: mortes e anos de guerra, ciência acumulada, religiosidade e esperança, poder militar e variação das florestas. O veredito pode ser aprovada (≥ 60), em observação (40 a 59) ou reprovada (< 40).

As nações começam diferentes de propósito. Aurora é democrática e científica; Basalto é autocrática e militarizada; Cedro é pobre e religiosa; Delta é comercial. Essas condições iniciais são escolhas do modelo e são ditas no filme.

## Rodar

```bash
node avaliacao/run.js mundo-20        # uma história completa no terminal
node avaliacao/survey.js 30           # resumo de 30 mundos (sementes diferentes)
```

## Gerar o filme

```bash
node avaliacao/build.js mundo-20 pasta/                      # quadros + roteiro
TTS_SCALE=0.9 venv/bin/python tools/film/tts.py pasta/cues.json pt_BR-faber-medium.onnx pasta/audio
node avaliacao/build.js schedule pasta/                      # agenda + narration.wav
cp pasta/film.json avaliacao/
node tools/film/record.js http://localhost:8765/avaliacao/film.html pasta/rec film.json
tools/film/make-video.sh pasta/rec/<arquivo>.webm <deslocamento> pasta/narration.wav <duração> a-avaliacao.mp4
```

O formato do vídeo segue um gênero de "mini-sociedades" simuladas: cidade isométrica em pixel art, contagem regressiva em letreiro de LED, painel de autoridades, barra de indicadores e legendas grandes. A arte, os nomes e o roteiro são próprios.

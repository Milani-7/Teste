/* Texto da aba Metodologia: premissas, regras, parâmetros e limites. */
(function (UI) {
  'use strict';
  UI.methodologyHTML = function () {
    const PT = window.PT;
    const rules = PT.Psych.STRATEGY_RULES.slice(1).map((r, k) => `<tr><td>${r.name}</td><td>${PT.D.strategies[k + 1].desc}</td><td><code>${r.f}</code></td></tr>`).join('');
    const laws = Object.entries(PT.Society.LAWS).map(([k, l]) => `<li>${l.name}${l.treatmentOnly ? ' <span class="muted small">(só existe quando as datas são conhecidas)</span>' : ''}</li>`).join('');
    return `
<h2>Metodologia</h2>
<p>Esta é uma <b>simulação baseada em agentes</b>. Cada um dos indivíduos é representado explicitamente, com traços próprios, e toma decisões a cada ano a partir de regras locais. Nenhum acontecimento histórico é roteirizado: indicadores, eventos e narração são derivados do estado dos indivíduos.</p>

<h3>Como ler os resultados — quatro tipos de afirmação</h3>
<ul>
<li><span class="tag DADO">DADO</span> valor medido diretamente na população simulada (contagens, médias, correlações).</li>
<li><span class="tag EVENTO">EVENTO</span> registro criado por uma regra quando um indicador cruza um limiar explícito. Cada evento guarda os números que o dispararam e a regra correspondente (aba Linha do tempo).</li>
<li><span class="tag INTERPRETAÇÃO">INTERPRETAÇÃO</span> leitura feita pelo narrador. Sempre indica qual mecanismo do modelo pode produzir o padrão e evita linguagem causal sobre o mundo real.</li>
<li><span class="tag HIPÓTESE">HIPÓTESE</span> questão que o modelo não permite testar (por não simular aquele aspecto).</li>
</ul>
<p><b>Importante:</b> regras de comportamento são hipóteses do modelo. Elas determinam a <i>direção</i> de cada efeito individual (por exemplo, “horizonte curto aumenta a utilidade da estratégia Intensidade”), mas não a frequência final de cada comportamento, que depende da distribuição conjunta de traços, horizontes, renda, família e interações. Para saber se um resultado depende de uma regra específica, altere os parâmetros ao criar uma civilização ou use o grupo-controle.</p>

<h3>1. A previsão da morte</h3>
<ul>
<li>A idade de morte de cada pessoa é sorteada <b>no nascimento</b> de uma tábua Gompertz-Makeham (com mortalidade infantil e excesso masculino de mortes jovens). Esperança de vida ao nascer: ~80 anos (mulheres) e ~74 (homens).</li>
<li>É <b>independente</b> de renda, hábitos, medicina, pais ou comportamento, e nunca muda. Ninguém morre antes nem depois dela.</li>
<li>Aos 18 anos a pessoa recebe a data. No ano 0 (“Dia da Revelação”), todos os adultos a recebem ao mesmo tempo. Imigrantes chegam já sabendo.</li>
<li>Quem morre antes dos 18 nunca conhece a própria data.</li>
<li>Cada pessoa decide se revela publicamente (extroversão, amabilidade, valor dado à privacidade, norma entre amigos, risco de discriminação observado, proximidade da morte). Uma vez pública, a data não volta a ser sigilosa. Cônjuges em namoro podem contar um ao outro, conforme a privacidade.</li>
</ul>

<h3>2. Indivíduos</h3>
<p>Nome e sobrenomes (herdados da mãe e do pai), sexo, orientação, data de nascimento, idade de morte, personalidade (Big Five), QI, valores (família, carreira, prazer, legado, altruísmo, privacidade), preferência sobre o horizonte do parceiro, desejo de filhos e de vê-los adultos, ideologia econômica, inclinação autoritária, religião e religiosidade, efeito individual da fé sobre a ansiedade, medo principal, objetivo, interesses, escolaridade, profissão, emprego, renda, patrimônio, dívida, negócio, contribuições previdenciárias, seguro, anuidade, família, até 4 amizades, estado psicológico (ansiedade, bem-estar, sentido, confiança), partido e movimentos. Traços e valores são parcialmente herdados (~40%) e parcialmente transmitidos pela cultura dos jovens adultos da época — por isso a cultura pode mudar entre gerações.</p>

<h3>3. Reação à descoberta: orientações de vida</h3>
<p>Ao receber a data, e depois a cada ~10 anos, ao cruzar 10 e 3 anos restantes, ou ao enviuvar, cada pessoa escolhe a orientação de maior utilidade. A utilidade combina traços e valores com funções do horizonte, mais um termo aleatório individual (Gumbel, escala 0,6). <code>H</code> é o parâmetro “influência da data nas decisões” (padrão 1). <i>curto</i> ≈ 1 quando faltam menos de ~15 anos; <i>longo</i> ≈ 1 com mais de ~50; <i>déficit</i> mede o quanto a data é pior que a esperada.</p>
<div class="table-wrap"><table><thead><tr><th>Orientação</th><th>Descrição</th><th>Utilidade (antes do ruído)</th></tr></thead><tbody>${rules}</tbody></table></div>
<p>Na aba Documentário, um <b>teste contrafactual</b> recalcula a escolha de cada pessoa sem o termo de horizonte e informa para que fração a data foi decisiva.</p>

<h3>4. Psicologia</h3>
<ul>
<li><b>Choque da revelação</b>: proporcional ao déficit em relação ao esperado e ao neuroticismo; datas melhores que o esperado trazem alívio.</li>
<li><b>Ansiedade</b> converge a cada ano para um alvo: neuroticismo + contagem regressiva conhecida (cresce exponencialmente nos últimos ~5 anos) + desemprego, pobreza e discriminação − cônjuge, amigos e sentido + efeito individual da fé. No controle, a contagem regressiva é substituída por uma incerteza difusa que cresce com a idade.</li>
<li><b>Efeito da fé</b>: cada pessoa tem um coeficiente próprio, de sinal variável (média = parâmetro, padrão 0). O modelo <b>não</b> pressupõe que religiosos sejam mais calmos.</li>
<li><b>Bem-estar, sentido e confiança</b> combinam renda relativa, vínculos, filhos, trabalho, militância, crises e experiências de discriminação.</li>
</ul>

<h3>5. Família e relacionamentos</h3>
<ul>
<li>Solteiros buscam parceiros com probabilidade que depende de extroversão, valor da família e orientação. Cada um avalia até 10 candidatos (idade, escolaridade, patrimônio, ideologia, religião, personalidade) e a união só ocorre se ambos aceitam.</li>
<li>Se conhece o horizonte do candidato, a pessoa o pondera conforme o quanto se importa: medo da viuvez, querer criar filhos juntos, culpa de deixar o outro só.</li>
<li>Divórcio: neuroticismo, amabilidade, incompatibilidade de orientações, bem-estar, religiosidade, norma cultural e, quando os horizontes são conhecidos, a assimetria entre eles ponderada pelo quanto cada um se importa. Raramente há separação no último par de anos de vida.</li>
<li>Fecundidade por idade, desejo de filhos, orientação, renda, subsídios e, quando a data é conhecida, a preferência individual de ver os filhos adultos (pode adiar/desistir ou acelerar).</li>
<li>Na morte: herança (cônjuge e filhos), viuvez, orfandade, luto dos pais.</li>
</ul>

<h3>6. Economia</h3>
<ul>
<li><b>Produção</b> Cobb-Douglas: Y = A·K<sup>0,33</sup>·L<sup>0,67</sup>. L é a soma da produtividade dos empregados (profissão, QI, experiência, conscienciosidade, esforço). K é a parte investida do patrimônio das próprias pessoas — maior para quem tem horizonte de planejamento longo. Salários e juros são produtividades marginais.</li>
<li><b>Educação</b> decidida aos 18 anos, após a revelação: QI, escolaridade e renda dos pais, valores e anos de trabalho que restarão.</li>
<li><b>Trabalho</b>: separações, contratações para atingir o desemprego-alvo, aposentadoria, saída voluntária quando o patrimônio cobre o horizonte conhecido. Empregadores que conhecem uma data curta reduzem a pontuação do candidato (parâmetro “discriminação”), salvo se a Lei da Igualdade Temporal estiver em vigor. O modelo conta quantas contratações deixaram de ocorrer apenas por esse desconto.</li>
<li><b>Desemprego-alvo</b>: taxa natural + reação à taxa de poupança agregada em relação ao nível dos 3 primeiros anos (demanda).</li>
<li><b>Consumo</b>: parte da renda (decrescente com a renda) + saque do patrimônio anuitizado pelo horizonte de planejamento. Quem conhece a data planeja exatamente até ela; quem não conhece planeja para além da esperança de vida (cautela). Motivo herança: valor de legado, filhos, riqueza.</li>
<li><b>Crédito</b>: bancos limitam a dívida pela capacidade de pagamento e pelo horizonte que conseguem observar (a data só se revelada ou se houver lei). Dívidas não quitadas na morte viram perdas; o prêmio de risco acompanha as perdas.</li>
<li><b>Seguro de vida</b>: prêmio pelo sinistro médio observado; cada pessoa decide comprar com a própria informação. Se a sinistralidade passa de 1,4 por três anos, a seguradora sai do mercado.</li>
<li><b>Anuidades</b>: preço pela tábua de vida + carregamento ajustado pela sobrevivência observada dos compradores.</li>
<li><b>Previdência</b> pública por repartição (benefício proporcional aos anos de contribuição); pode ser reformada ou substituída por capitalização.</li>
<li><b>Governo</b>: imposto de renda com regra fiscal, imposto sobre herança, seguro-desemprego, assistência, bens públicos, custos de políticas.</li>
<li><b>Produtividade total</b> cresce com a escolaridade superior e o empreendedorismo (hipótese padrão de crescimento).</li>
</ul>

<h3>7. Política e instituições</h3>
<ul>
<li>Movimentos: <b>Tempo Breve</b> (quem morrerá antes dos 55), <b>Liga dos Longevos</b> (88 ou mais), <b>Privacidade Temporal</b>. A adesão depende de um índice de queixa construído a partir de experiências simuladas (discriminação, contribuições sem retorno, leis que afetam o grupo), da extroversão, de a pessoa ter revelado a data e do tamanho do movimento.</li>
<li>Movimentos com mais de 5% dos adultos viram partidos. Um partido populista surge quando a confiança média cai abaixo de 40 e há sinal de crise.</li>
<li>Eleições a cada 4 anos (representação proporcional, 100 cadeiras, cláusula de 2%). Voto por proximidade ideológica, identidade de grupo, confiança e apelo populista.</li>
<li>Propostas entram em pauta quando um gatilho é atingido (crise previdenciária, perdas bancárias, colapso do seguro, diferença de emprego, desigualdade, fecundidade baixa, força de movimentos, governo populista). Cada partido vota segundo o apoio médio de seus eleitores; o apoio individual combina interesse próprio <i>calculado com o horizonte da pessoa</i>, ideologia, valores e urgência fiscal.</li>
</ul>
<p>Propostas possíveis:</p><ul>${laws}</ul>

<h3>8. Religião e sentido</h3>
<ul>
<li>Distribuição inicial semelhante à brasileira. Religião herdada dos pais na maioria dos casos; conversões por contágio entre amigos; deriva da religiosidade com idade, escolaridade e abertura.</li>
<li>Na revelação, quem pertence a uma tradição com forte doutrina do livre-arbítrio pode entrar em crise de fé; outros leem a data como providência. Não religiosos ansiosos podem se converter.</li>
<li>Pessoas em busca espiritual sem acolhimento podem fundar novos movimentos (religiosos ou filosóficos). A doutrina reflete o horizonte do subgrupo fundador e o movimento atrai quem tem horizonte compatível.</li>
</ul>

<h3>9. Demografia e migração</h3>
<p>Nascimentos, mortes pelo destino, casamentos, divórcios, emigração (bem-estar, abertura, idade, confiança, privacidade sob registro obrigatório) e imigração (crescimento e desemprego). Indicadores: fecundidade total, taxas brutas, pirâmide, idade média ao morrer, idade de morte média por coorte (constante por construção — serve de verificação).</p>

<h3>10. Integridade e reprodutibilidade</h3>
<ul>
<li>Todo o acaso vem de um gerador determinístico (xoshiro128**) com semente: a mesma semente e os mesmos parâmetros reproduzem a mesma história, inclusive após salvar e carregar.</li>
<li>O narrador e as consultas não consomem o gerador da simulação.</li>
<li><b>Grupo-controle</b>: mesmas regras, ninguém recebe a data. Diferenças entre tratamento e controle são efeitos da revelação <i>dentro do modelo</i>; diferenças entre sementes medem o acaso.</li>
<li>No controle, os grupos “por destino” continuam sendo calculados com a idade de morte real (que ninguém conhece): servem como placebo — diferenças ali indicam ruído ou efeitos mecânicos de idade, não comportamento.</li>
<li>Associações são apresentadas como associações. A correlação entre destinos de casais, por exemplo, é calculada descontando a idade de cada um no casamento, para remover a correlação mecânica criada por casais de idades parecidas.</li>
</ul>

<h3>A cidade animada</h3>
<ul>
<li>Os moradores que aparecem na cidade são <b>pessoas reais da simulação</b>: cerca de 200, em famílias inteiras. Quando alguém morre, se muda ou o bairro fica vazio, novas famílias são sorteadas entre os habitantes. O sorteio usa um gerador próprio e não altera a história.</li>
<li>Idade, profissão, emprego, orientação de vida (cor da camisa), religião, revelação da data (ponto sobre a cabeça), casamentos, filhos e a morte na data exata vêm do estado de cada pessoa.</li>
<li>O caminho diário (casa → trabalho, escola ou templo → casa) é uma <b>ilustração</b> do estado de cada pessoa, não um comportamento simulado: a simulação é anual.</li>
<li>Os prédios e as multidões traduzem indicadores agregados da população inteira: casas ocupadas conforme a população, torres conforme o PIB por habitante, lojas abertas conforme o empreendedorismo, desempregados na praça, aposentados no parque, fiéis nos templos, protestos quando há movimentos ou votações, seguradora fechada quando o mercado colapsa, cemitério proporcional às mortes acumuladas.</li>
</ul>

<h3>Limitações conhecidas</h3>
<ul>
<li>Economia fechada, sem mercado imobiliário nem preços de ativos; um único banco e uma única seguradora representativos.</li>
<li>Não há crime, saúde física, acidentes ou comportamento de risco (ninguém pode morrer antes da data, o que tornaria essas dimensões especialmente interessantes).</li>
<li>Coeficientes de comportamento foram escolhidos por plausibilidade, não estimados com dados — servem para explorar consequências, não para prever o mundo real.</li>
<li>Com 100.000 habitantes, grupos pequenos (por exemplo, quem morrerá antes dos 50 entre os adultos vivos) têm poucas centenas de pessoas e suas taxas oscilam.</li>
</ul>`;
  };
})(window.UI = window.UI || {});

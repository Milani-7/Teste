/* Tabelas fixas: nomes, profissões, religiões, estratégias de vida, partidos. */
(function (PT) {
  'use strict';
  const D = {};

  D.femaleNames = ['Ana','Maria','Juliana','Fernanda','Patrícia','Aline','Camila','Bruna','Amanda','Letícia','Larissa','Mariana','Gabriela','Beatriz','Luana','Rafaela','Isabela','Carolina','Vanessa','Débora','Tatiane','Renata','Sabrina','Natália','Jéssica','Priscila','Daniela','Simone','Cláudia','Luciana','Adriana','Helena','Alice','Laura','Valentina','Sofia','Manuela','Lívia','Lorena','Cecília','Heloísa','Antônia','Francisca','Raimunda','Terezinha','Conceição','Josefa','Rosa','Marta','Clara','Yasmin','Rebeca','Elisa','Joana','Vitória','Lúcia','Irene','Olívia','Nair','Glória','Iara','Jaciara','Kátia','Regina','Sônia','Vera'];
  D.maleNames = ['José','João','Antônio','Francisco','Carlos','Paulo','Pedro','Lucas','Luiz','Marcos','Luís','Gabriel','Rafael','Daniel','Marcelo','Bruno','Eduardo','Felipe','Raimundo','Rodrigo','Manoel','Mateus','André','Fernando','Fábio','Leonardo','Gustavo','Guilherme','Leandro','Tiago','Anderson','Ricardo','Márcio','Jorge','Sebastião','Alexandre','Roberto','Edson','Diego','Vítor','Sérgio','Cláudio','Davi','Arthur','Heitor','Bernardo','Samuel','Miguel','Théo','Enzo','Benício','Joaquim','Caio','Otávio','Henrique','Renato','Wagner','Severino','Benedito','Ulisses','Iago','Ícaro','Nelson','Rui'];
  D.surnames = ['Silva','Santos','Oliveira','Souza','Rodrigues','Ferreira','Alves','Pereira','Lima','Gomes','Costa','Ribeiro','Martins','Carvalho','Almeida','Lopes','Soares','Fernandes','Vieira','Barbosa','Rocha','Dias','Nascimento','Andrade','Moreira','Nunes','Marques','Machado','Mendes','Freitas','Cardoso','Ramos','Gonçalves','Santana','Teixeira','Araújo','Pinto','Correia','Moura','Cavalcanti','Monteiro','Batista','Campos','Duarte','Farias','Barros','Medeiros','Rezende','Siqueira','Tavares','Xavier','Brandão','Coelho','Fonseca','Guimarães','Pires','Queiroz','Sampaio','Viana','Bezerra','Peixoto','Prado','Macedo','Aguiar','Bastos','Lacerda','Paiva','Leite','Matos','Borges','Nogueira','Sales','Assis','Torres','Bittencourt','Albuquerque','Figueiredo','Jesus','Magalhães','Otoni'];

  // prod = produtividade relativa; edu = escolaridade mínima; fame = potencial de notoriedade
  D.professions = [
    { name: 'Sem ocupação', prod: 0, edu: 0, fame: 0 },
    { name: 'Agricultor(a)', prod: 0.70, edu: 0, fame: 0 },
    { name: 'Operário(a)', prod: 0.80, edu: 0, fame: 0 },
    { name: 'Comerciante', prod: 0.90, edu: 1, fame: 0.05 },
    { name: 'Motorista', prod: 0.80, edu: 0, fame: 0 },
    { name: 'Técnico(a)', prod: 1.00, edu: 1, fame: 0 },
    { name: 'Professor(a)', prod: 1.05, edu: 2, fame: 0.05 },
    { name: 'Enfermeiro(a)', prod: 1.10, edu: 2, fame: 0 },
    { name: 'Médico(a)', prod: 2.00, edu: 3, fame: 0.1 },
    { name: 'Engenheiro(a)', prod: 1.70, edu: 2, fame: 0.05 },
    { name: 'Advogado(a)', prod: 1.60, edu: 2, fame: 0.1 },
    { name: 'Programador(a)', prod: 1.60, edu: 2, fame: 0.05 },
    { name: 'Artista', prod: 0.90, edu: 1, fame: 1 },
    { name: 'Atleta', prod: 1.00, edu: 0, fame: 1 },
    { name: 'Cientista', prod: 1.60, edu: 3, fame: 0.6 },
    { name: 'Servidor(a) público(a)', prod: 1.10, edu: 1, fame: 0.05 },
    { name: 'Empresário(a)', prod: 1.30, edu: 1, fame: 0.4 },
    { name: 'Líder religioso(a)', prod: 0.80, edu: 1, fame: 0.7 },
    { name: 'Político(a)', prod: 1.30, edu: 2, fame: 1 },
    { name: 'Cuidador(a)', prod: 0.75, edu: 0, fame: 0 },
    { name: 'Jornalista', prod: 1.10, edu: 2, fame: 0.6 },
    { name: 'Financista', prod: 1.90, edu: 2, fame: 0.2 },
    { name: 'Vendedor(a)', prod: 0.85, edu: 1, fame: 0 },
    { name: 'Pedreiro(a)', prod: 0.80, edu: 0, fame: 0 },
  ];
  D.PROF_ENTREPRENEUR = 16; D.PROF_RELIGIOUS = 17; D.PROF_POLITICIAN = 18;
  // pesos de ocupação por escolaridade (índice = profissão)
  D.profWeightsByEdu = [
    [0, 14, 22, 6, 10, 2, 0, 0, 0, 0, 0, 0, 2, 2, 0, 2, 1, 1, 0, 12, 0, 0, 10, 14],
    [0, 4, 12, 12, 8, 14, 0, 0, 0, 0, 0, 0, 4, 2, 0, 12, 3, 2, 0, 6, 0, 0, 14, 5],
    [0, 1, 2, 4, 1, 6, 16, 10, 0, 9, 8, 10, 4, 1, 0, 12, 4, 1, 2, 1, 4, 5, 3, 0],
    [0, 0, 0, 1, 0, 2, 12, 4, 18, 10, 10, 10, 3, 0, 14, 8, 4, 1, 3, 0, 3, 7, 0, 0],
  ];
  D.eduNames = ['Fundamental', 'Médio', 'Superior', 'Pós-graduação'];

  // providence: lê a data como plano divino; conflict: tensão com doutrina do livre-arbítrio
  D.religions = [
    { name: 'Católica', share: 0.50, providence: 0.6, conflict: 0.45, kind: 'tradicional' },
    { name: 'Evangélica', share: 0.27, providence: 0.8, conflict: 0.35, kind: 'tradicional' },
    { name: 'Espírita', share: 0.03, providence: 0.75, conflict: 0.10, kind: 'tradicional' },
    { name: 'Afro-brasileira', share: 0.02, providence: 0.6, conflict: 0.20, kind: 'tradicional' },
    { name: 'Outras religiões', share: 0.03, providence: 0.5, conflict: 0.40, kind: 'tradicional' },
    { name: 'Sem religião', share: 0.12, providence: 0.2, conflict: 0.0, kind: 'secular' },
    { name: 'Ateu / agnóstico', share: 0.03, providence: 0.0, conflict: 0.0, kind: 'secular' },
  ];
  D.REL_NONE = 5; D.REL_ATHEIST = 6; D.MAX_RELIGIONS = 10;

  D.strategies = [
    { key: 'none', name: 'Ainda não sabe', desc: 'Menor de 18 anos; não recebeu a previsão.' },
    { key: 'intensidade', name: 'Intensidade', desc: 'Aproveitar intensamente o tempo restante.' },
    { key: 'estabilidade', name: 'Estabilidade', desc: 'Buscar estabilidade e formar família.' },
    { key: 'dissipacao', name: 'Dissipação', desc: 'Gastar todo o patrimônio antes de morrer.' },
    { key: 'legado', name: 'Legado', desc: 'Economizar para deixar herança.' },
    { key: 'angustia', name: 'Angústia', desc: 'Vida dominada pelo medo da data.' },
    { key: 'transcendencia', name: 'Transcendência', desc: 'Buscar significado religioso ou espiritual.' },
    { key: 'ambicao', name: 'Ambição', desc: 'Tornar-se mais ambicioso enquanto há tempo.' },
    { key: 'desapego', name: 'Desapego', desc: 'Abandonar projetos de longo prazo.' },
    { key: 'dedicacao', name: 'Dedicação', desc: 'Dedicar a vida a outras pessoas.' },
    { key: 'indiferenca', name: 'Indiferença', desc: 'Ignorar a previsão e seguir como antes.' },
  ];
  D.NSTRAT = D.strategies.length;

  D.fears = ['morrer antes de ver os filhos crescerem', 'a solidão', 'a pobreza', 'ser esquecido', 'a decadência do corpo', 'desperdiçar o tempo', 'perder quem ama', 'o que vem depois da morte'];
  D.goals = ['formar uma família', 'enriquecer', 'viajar e colecionar experiências', 'deixar um legado', 'ajudar os outros', 'dominar um ofício', 'encontrar sentido espiritual', 'segurança financeira', 'reconhecimento público', 'liberdade pessoal'];
  D.interests = ['música', 'futebol', 'literatura', 'culinária', 'tecnologia', 'política', 'religião', 'viagens', 'jardinagem', 'cinema', 'ciência', 'artesanato', 'dança', 'história', 'natureza', 'jogos'];

  D.jobNames = ['Criança/estudante', 'Empregado(a)', 'Desempregado(a)', 'Aposentado(a)', 'Fora da força de trabalho', 'Empreendedor(a)'];
  D.JOB = { NONE: 0, EMP: 1, UNEMP: 2, RET: 3, OUT: 4, ENT: 5 };

  D.basePartyDefs = [
    { name: 'Partido Social Trabalhista', short: 'PST', ideo: -45, group: 0, populist: 0 },
    { name: 'Partido do Centro Democrático', short: 'PCD', ideo: 0, group: 0, populist: 0 },
    { name: 'Partido Liberal Conservador', short: 'PLC', ideo: 45, group: 0, populist: 0 },
  ];

  D.lifeEventNames = {
    1: 'Nasceu', 2: 'Recebeu a previsão', 3: 'Casou-se', 4: 'Divorciou-se', 5: 'Teve um filho', 6: 'Ficou viúvo(a)',
    7: 'Perdeu o emprego', 8: 'Conseguiu emprego', 9: 'Aposentou-se', 10: 'Deixou de trabalhar por escolha', 11: 'Abriu um negócio',
    12: 'Faliu', 13: 'Mudou de religião', 14: 'Revelou publicamente a própria data', 15: 'Mudou de estratégia de vida',
    16: 'Imigrou', 17: 'Emigrou', 18: 'Morreu', 19: 'Recebeu herança', 20: 'Perdeu o pai ou a mãe', 21: 'Fundou um movimento',
    22: 'Entrou na universidade', 23: 'Formou-se', 24: 'Teve crédito negado', 25: 'Comprou anuidade vitalícia', 26: 'Perdeu um filho',
    27: 'Aderiu a um movimento político',
  };
  D.EV = { BORN: 1, REVEAL: 2, MARRY: 3, DIVORCE: 4, CHILD: 5, WIDOW: 6, JOBLOSS: 7, HIRED: 8, RETIRE: 9, QUIT: 10, BUSINESS: 11, BANKRUPT: 12, CONVERT: 13, DISCLOSE: 14, STRATEGY: 15, IMMIGRATE: 16, EMIGRATE: 17, DIED: 18, INHERIT: 19, ORPHAN: 20, FOUND: 21, UNI: 22, GRAD: 23, CREDITDENIED: 24, ANNUITY: 25, LOSTCHILD: 26, JOINMOV: 27 };

  PT.D = D;
})(globalThis.PT = globalThis.PT || {});

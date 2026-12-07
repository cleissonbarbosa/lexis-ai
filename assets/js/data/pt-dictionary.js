/**
 * Compact client-side Portuguese & English word dictionaries for fast
 * prefix autocomplete and Levenshtein spell correction during fingerspelling.
 */

const PT_WORDS = [
  "ABRAÇO", "ABRIR", "ACESSIBILIDADE", "AGORA", "ÁGUA", "AJUDA", "AJUDAR", "ALEGRIA", "ALMOÇO",
  "ALUNO", "AMANHÃ", "AMIGO", "AMIGA", "AMOR", "ANDAR", "ANIMAL", "ANO", "ANTES", "AQUI", "APRENDER",
  "AULA", "AVISO", "AZUL", "BANHEIRO", "BARATO", "BEBER", "BEIJO", "BEM", "BOA", "BOM", "BONITO",
  "BRASIL", "BRINCAR", "BUSCAR", "CABEÇA", "CADA", "CADEIRA", "CAFÉ", "CAIR", "CALMA", "CALOR",
  "CAMA", "CAMINHO", "CANTAR", "CARRO", "CARTA", "CASA", "CASAMENTO", "CEDO", "CELULAR", "CENTRO",
  "CERTO", "CHAVE", "CHEGAR", "CHUVA", "CIDADE", "CINCO", "CLARO", "COISA", "COM", "COMEÇAR",
  "COMER", "COMIDA", "COMO", "COMPRAR", "COMPUTADOR", "COMUNICAÇÃO", "CONHECER", "CONTA", "CONTAR",
  "CONVERSA", "CONVERSAR", "COR", "CORAÇÃO", "CORPO", "CORRER", "CRIANÇA", "CUIDADO", "CUIDAR",
  "CURSO", "DAR", "DATA", "DE", "DEIXAR", "DEPOIS", "DESCANSAR", "DESCULPA", "DESDE", "DEUS",
  "DEZ", "DIA", "DIFÍCIL", "DINHEIRO", "DIREITA", "DIREITO", "DIZER", "DOENÇA", "DOIS", "DOR",
  "DORMIR", "DÚVIDA", "EDUCAÇÃO", "ELA", "ELE", "ELES", "EM", "EMPRESA", "ENCONTRAR", "ENDEREÇO",
  "ENFERMEIRO", "ENSINAR", "ENTENDER", "ENTRAR", "ENTRE", "ENVIAR", "ERRADO", "ESCOLA", "ESCOLHER",
  "ESCREVER", "ESCUTAR", "ESPERAR", "ESQUERDA", "ESQUECER", "ESSE", "ESTA", "ESTAÇÃO", "ESTAR",
  "ESTE", "ESTUDAR", "EU", "EXAME", "EXEMPLO", "FÁCIL", "FALAR", "FALTA", "FAMÍLIA", "FAVOR",
  "FAZER", "FECHAR", "FELIZ", "FÉRIAS", "FESTA", "FICAR", "FILHA", "FILHO", "FILME", "FIM",
  "FLOR", "FOME", "FORA", "FORÇA", "FOTO", "FRASE", "FRENTE", "FRIO", "FRUTA", "FUTURO",
  "GANHAR", "GATO", "GENTE", "GOSTAR", "GRAÇAS", "GRANDE", "GRUPO", "GUARDAR", "HISTÓRIA", "HOJE",
  "HOMEM", "HORA", "HOSPITAL", "IDEIA", "IGREJA", "IGUAL", "IMAGEM", "IMPORTANTE", "INCLUSÃO",
  "INFORMAÇÃO", "INÍCIO", "INTERNET", "INTÉRPRETE", "IR", "IRMÃ", "IRMÃO", "ISSO", "JÁ", "JANELA",
  "JANTAR", "JARDIM", "JEITO", "JOGO", "JOVEM", "JUNTO", "JUNTOS", "LADO", "LEITE", "LEMBRAR",
  "LER", "LETRA", "LEVAR", "LEXIS", "LIBRAS", "LIÇÃO", "LIGAR", "LIMPO", "LINDO", "LÍNGUA",
  "LIVRO", "LOGO", "LOJA", "LONGE", "LUA", "LUGAR", "LUZ", "MÃE", "MAIOR", "MAIS", "MAL",
  "MANDAR", "MANHÃ", "MÃO", "MAR", "MAS", "MÉDICO", "MEDO", "MEIO", "MELHOR", "MENINA", "MENINO",
  "MENOS", "MENSAGEM", "MERCADO", "MÊS", "MESA", "MESMO", "MEU", "MIL", "MINHA", "MINUTO",
  "MOÇA", "MOÇO", "MOMENTO", "MORAR", "MOSTRAR", "MOTIVO", "MUITO", "MULHER", "MUNDO", "MÚSICA",
  "NA", "NADA", "NÃO", "NASCER", "NATAL", "NATUREZA", "NECESSÁRIO", "NEM", "NENHUM", "NESSA",
  "NESTE", "NINGUÉM", "NO", "NOITE", "NOME", "NORMAL", "NÓS", "NOSSO", "NOTA", "NOTÍCIA",
  "NOVE", "NOVO", "NÚMERO", "NUNCA", "OBRIGADA", "OBRIGADO", "OI", "OITO", "OLÁ", "OLHAR",
  "OLHO", "ONDE", "ÔNIBUS", "ONTEM", "OPÇÃO", "OPINIÃO", "ORDEM", "OU", "OUTRO", "OUVINTE",
  "OUVIR", "PACIENTE", "PAGAR", "PAI", "PAÍS", "PALAVRA", "PÃO", "PAPEL", "PARA", "PARABÉNS",
  "PARAR", "PARECER", "PARTE", "PASSADO", "PASSAR", "PASSEAR", "PAZ", "PÉ", "PEDIR", "PEGAR",
  "PELO", "PENSAR", "PEQUENO", "PERDER", "PERDÃO", "PERGUNTA", "PERGUNTAR", "PERTO", "PESSOA",
  "PESSOAS", "PIOR", "PLANO", "POBRE", "POUCO", "PODER", "POIS", "POLÍCIA", "PONTO", "POR",
  "PORQUE", "PORTA", "PORTUGUÊS", "POSSÍVEL", "POVO", "PRAÇA", "PRAIA", "PRATO", "PRAZER",
  "PRECISAR", "PREÇO", "PREFERIR", "PREOCUPAR", "PREPARAR", "PRESENTE", "PRETO", "PRIMEIRO",
  "PROBLEMA", "PROCURAR", "PROFESSOR", "PROFESSORA", "PROJETO", "PRONTO", "PRÓPRIO", "PRÓXIMO",
  "PÚBLICO", "PULAR", "QUADRADO", "QUAL", "QUALQUER", "QUANDO", "QUANTO", "QUARTO", "QUASE",
  "QUATRO", "QUE", "QUEBRAR", "QUEM", "QUENTE", "QUERER", "QUERIDO", "QUESTÃO", "QUIETO",
  "RÁPIDO", "RAZÃO", "REAL", "RECEBER", "REDE", "REMÉDIO", "REPETIR", "RESPEITO", "RESPONDER",
  "RESPOSTA", "RESTAURANTE", "REUNIÃO", "RICO", "RIO", "RIR", "ROSA", "ROSTO", "ROUPA", "RUA",
  "RUIM", "SÁBADO", "SABER", "SAIR", "SALA", "SALÁRIO", "SAUDADE", "SAÚDE", "SE", "SEDE",
  "SEGUIR", "SEGUNDA", "SEGUNDO", "SEGURANÇA", "SEIS", "SEM", "SEMANA", "SEMPRE", "SENHA",
  "SENHOR", "SENHORA", "SENTAR", "SENTIDO", "SENTIR", "SER", "SÉRIO", "SERVIÇO", "SETE", "SEU",
  "SIM", "SIMPLES", "SINAL", "SINAIS", "SISTEMA", "SITUAÇÃO", "SÓ", "SOBRE", "SOCIEDADE",
  "SOCORRO", "SOL", "SOM", "SONHO", "SONO", "SORRISO", "SORTE", "SOZINHO", "SUA", "SUBIR",
  "SUCESSO", "SUCO", "SUL", "SURDO", "SURDA", "TALVEZ", "TAMANHO", "TAMBÉM", "TANTO", "TARDE",
  "TAREFA", "TÁXI", "TE", "TECLADO", "TELA", "TELEFONE", "TEMPO", "TENTAR", "TER", "TERÇA",
  "TERCEIRO", "TERMINAR", "TERRA", "TESTE", "TEXTO", "TIA", "TIME", "TIO", "TIPO", "TIRAR",
  "TOCAR", "TODO", "TODOS", "TOMAR", "TRABALHAR", "TRABALHO", "TRADUZIR", "TRAZER", "TREM",
  "TRÊS", "TRISTE", "TROCAR", "TU", "TUDO", "TURMA", "ÚLTIMO", "UM", "UMA", "UNIDADE",
  "UNIVERSIDADE", "URGENTE", "USAR", "ÚTIL", "VAGA", "VALER", "VALOR", "VAMOS", "VÁRIOS",
  "VELHO", "VENDER", "VENTO", "VER", "VERÃO", "VERDADE", "VERDE", "VERMELHO", "VEZ", "VIAGEM",
  "VIAJAR", "VIDA", "VÍDEO", "VINTE", "VIR", "VISITA", "VISITAR", "VIVER", "VIVO", "VOCÊ",
  "VOCÊS", "VOLTAR", "VONTADE", "VOZ", "ZERO"
];

const EN_WORDS = [
  "ABOUT", "ACCESS", "AFTER", "AGAIN", "ALL", "ALWAYS", "AND", "ANSWER", "ANY", "APPLE", "ARE",
  "ASK", "BACK", "BAD", "BATHROOM", "BEAUTIFUL", "BECAUSE", "BEFORE", "BEGIN", "BEST", "BETTER",
  "BIG", "BOOK", "BROTHER", "BUSY", "BUY", "CALL", "CAN", "CAR", "CARE", "CAT", "CHANGE", "CHILD",
  "CITY", "CLASS", "CLEAN", "CLOSE", "COFFEE", "COLD", "COME", "COMPUTER", "COOL", "COUNTRY",
  "DAD", "DAY", "DEAF", "DINNER", "DOCTOR", "DOG", "DONE", "DOOR", "DRINK", "EARLY", "EASY",
  "EAT", "EMAIL", "END", "ENGLISH", "ENOUGH", "EVERY", "EXCUSE", "FAMILY", "FAST", "FATHER",
  "FEEL", "FIND", "FINE", "FINISH", "FIRST", "FIVE", "FOOD", "FOR", "FOUR", "FREE", "FRIEND",
  "FROM", "FUN", "FUTURE", "GAME", "GET", "GIRL", "GIVE", "GO", "GOOD", "GREAT", "GROUP", "HAND",
  "HAPPY", "HARD", "HAVE", "HE", "HEAD", "HEALTH", "HEAR", "HEART", "HELLO", "HELP", "HER",
  "HERE", "HI", "HOME", "HOPE", "HOSPITAL", "HOT", "HOUR", "HOUSE", "HOW", "HUNGRY", "IDEA",
  "IMPORTANT", "IN", "INTERNET", "INTERPRETER", "IS", "IT", "JOB", "JUST", "KEEP", "KEY", "KIND",
  "KNOW", "LANGUAGE", "LATE", "LEARN", "LEFT", "LETTER", "LEXIS", "LIFE", "LIGHT", "LIKE", "LINE",
  "LISTEN", "LITTLE", "LIVE", "LONG", "LOOK", "LOVE", "LUNCH", "MAKE", "MAN", "MANY", "ME",
  "MEET", "MESSAGE", "MILK", "MINUTE", "MOM", "MONEY", "MONTH", "MORE", "MORNING", "MOTHER",
  "MOVE", "MOVIE", "MUCH", "MUSIC", "MY", "NAME", "NEAR", "NEED", "NEVER", "NEW", "NEXT", "NICE",
  "NIGHT", "NINE", "NO", "NOT", "NOW", "NUMBER", "OF", "OFFICE", "OFTEN", "OK", "OLD", "ON",
  "ONE", "ONLY", "OPEN", "OR", "OTHER", "OUR", "OUT", "PAPER", "PARK", "PART", "PARTY", "PAY",
  "PEACE", "PEOPLE", "PERSON", "PHONE", "PHOTO", "PLACE", "PLAN", "PLAY", "PLEASE", "POINT",
  "POLICE", "POSSIBLE", "PRACTICE", "PRICE", "PROBLEM", "PROJECT", "QUESTION", "QUICK", "QUIET",
  "RAIN", "READ", "READY", "REAL", "RED", "REMEMBER", "REPEAT", "REST", "RIGHT", "ROOM", "RUN",
  "SAD", "SAFE", "SAME", "SAY", "SCHOOL", "SCREEN", "SEARCH", "SECOND", "SEE", "SEND", "SEVEN",
  "SHARE", "SHE", "SHOP", "SHORT", "SHOW", "SICK", "SIGN", "SIMPLE", "SISTER", "SIT", "SIX",
  "SLEEP", "SLOW", "SMALL", "SMILE", "SO", "SOME", "SON", "SOON", "SORRY", "SOUND", "SPEAK",
  "START", "STAY", "STOP", "STORE", "STORY", "STREET", "STRONG", "STUDENT", "STUDY", "SUN",
  "SURE", "TABLE", "TAKE", "TALK", "TEA", "TEACH", "TEACHER", "TEAM", "TELL", "TEN", "TEST",
  "TEXT", "THANK", "THANKS", "THAT", "THE", "THEIR", "THEM", "THEN", "THERE", "THESE", "THEY",
  "THING", "THINK", "THIRSTY", "THIS", "THREE", "TIME", "TIRED", "TO", "TODAY", "TOGETHER",
  "TOMORROW", "TOO", "TRAIN", "TRANSLATE", "TRAVEL", "TREE", "TRUE", "TRY", "TWO", "UNDERSTAND",
  "UP", "URGENT", "US", "USE", "VERY", "VIDEO", "VISIT", "VOICE", "WAIT", "WALK", "WANT", "WARM",
  "WATCH", "WATER", "WAY", "WE", "WEATHER", "WEEK", "WELCOME", "WELL", "WHAT", "WHEN", "WHERE",
  "WHICH", "WHITE", "WHO", "WHY", "WILL", "WINDOW", "WITH", "WOMAN", "WORD", "WORK", "WORLD",
  "WORRY", "WRITE", "WRONG", "YEAR", "YELLOW", "YES", "YESTERDAY", "YOU", "YOUNG", "YOUR", "ZERO"
];

function stripAccents(str) {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/Ç/g, "C");
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const prev = new Uint16Array(b.length + 1);
  const curr = new Uint16Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    prev.set(curr);
  }
  return prev[b.length];
}

const INDEXED_CACHE = new Map();

function getIndexedDict(locale) {
  const key = locale === "en" ? "en" : "pt";
  if (INDEXED_CACHE.has(key)) return INDEXED_CACHE.get(key);

  const list = key === "en" ? EN_WORDS : PT_WORDS;
  const indexed = list.map((word) => ({
    word,
    plain: stripAccents(word)
  }));
  INDEXED_CACHE.set(key, indexed);
  return indexed;
}

/**
 * Returns up to `limit` autocomplete / spell-correction suggestions
 * for the trailing word fragment of a sentence.
 */
export function suggestWords(sentence, locale = "pt-BR", limit = 5) {
  if (!sentence || /[\s.,!?;:]$/.test(sentence)) {
    return [];
  }

  const parts = sentence.split(/\s+/);
  const current = parts[parts.length - 1];
  if (!current || current.length < 1 || !/^[A-Za-zÀ-ÿ]+$/.test(current)) {
    return [];
  }

  const query = stripAccents(current.toUpperCase());
  const dict = getIndexedDict(locale);
  const prefixMatches = [];
  const fuzzyMatches = [];

  for (const entry of dict) {
    if (entry.plain === query) {
      // Exact match (maybe adds proper accent like AGUA -> ÁGUA)
      if (entry.word !== current.toUpperCase()) {
        prefixMatches.unshift({ word: entry.word, score: 0 });
      }
      continue;
    }

    if (entry.plain.startsWith(query)) {
      prefixMatches.push({ word: entry.word, score: entry.plain.length - query.length + 1 });
      continue;
    }

    if (query.length >= 3 && Math.abs(entry.plain.length - query.length) <= 1) {
      const dist = levenshtein(query, entry.plain);
      if (dist <= 1) {
        fuzzyMatches.push({ word: entry.word, score: 10 + dist });
      }
    }
  }

  prefixMatches.sort((a, b) => a.score - b.score || a.word.localeCompare(b.word));
  fuzzyMatches.sort((a, b) => a.score - b.score || a.word.localeCompare(b.word));

  const merged = [...prefixMatches, ...fuzzyMatches];
  const seen = new Set();
  const output = [];
  for (const item of merged) {
    if (!seen.has(item.word)) {
      seen.add(item.word);
      output.push(item.word);
      if (output.length >= limit) break;
    }
  }
  return output;
}

/**
 * Replaces the last partial word of `sentence` with `chosenWord` + trailing space.
 */
export function applyWordSuggestion(sentence, chosenWord) {
  if (!chosenWord) return sentence;
  const idx = sentence.lastIndexOf(" ");
  if (idx === -1) {
    return `${chosenWord} `;
  }
  return `${sentence.slice(0, idx + 1)}${chosenWord} `;
}

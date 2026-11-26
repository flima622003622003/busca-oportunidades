# Busca Oportunidades

Site que reúne, a partir do blog [Cursos, Concursos e Oportunidades](https://vejahistoria1.blogspot.com/):

- **Mestrado** e **Doutorado** (um post "Mestrado e Doutorado" aparece nas duas abas)
- **Tutor / EaD**: mediador pedagógico, professor formador, regente, orientador de TCC, coordenador de polo/tutoria, UAB
- **Professor de Ensino Superior**: com a etiqueta "efetivo (concurso)" ou "substituto/visitante"
- **Demais concursos**: qualquer outro concurso, processo seletivo, credenciamento ou contratação
- Pós-doutorado e Outros posts (cursos, especializações, eventos)

## Como usar o site

- **Abas** por categoria e **filtro por UF** (estado, "Nacional" para órgãos federais, ou "UF não identificada")
- **Situação**: inscrições abertas (padrão), abertas + sem prazo identificado, todas, encerradas
- **Busca** por qualquer palavra, sem precisar de acento: `UFMA`, `historia`, `UAB`, `bolsa`…
- **☆ Favoritar** e **Marcar como visto**: ficam salvos no aparelho de quem usa
- **↻ Atualizar agora**: consulta o blog na hora e mostra o que saiu depois da última atualização automática

Cada cartão mostra prazo e dias restantes (laranja = 5 dias ou menos), UF, bolsa, requisitos,
links diretos para o edital ou a inscrição e o link para o post completo no blog.

## Como se mantém atualizado

1. **GitHub Actions** (`.github/workflows/atualizar.yml`) roda `node coletar.mjs` a cada 5 minutos.
   Só faz commit e republica o site quando aparece post novo ou alterado.
   O GitHub pode atrasar execuções agendadas em horário de pico.
2. **A página**, enquanto está aberta, consulta o próprio blog a cada 5 minutos e no botão
   "Atualizar agora". Assim nada depende só do agendamento do GitHub.

As regras (categoria, prazo, UF, links) ficam num único arquivo, `docs/regras.js`, usado tanto
pelo navegador quanto pelo Actions. Se mudar alguma regra, rode o Actions manualmente com
"reprocessar" marcado, ou só faça push: um push que mexe em `docs/regras.js` reprocessa tudo.

> O GitHub desliga execuções agendadas de repositórios sem atividade por 60 dias e avisa por
> e-mail. Se acontecer, basta abrir a aba **Actions** e clicar em **Enable workflow**.

## Rodar no computador

```
node coletar.mjs                  # atualiza docs/dados.json (Node 22+)
node coletar.mjs --reprocessar    # baixa a janela inteira de novo
npx serve docs                    # ou: python -m http.server -d docs
```

## Como as regras funcionam

- **Categoria** pelo título do post. Cursos EaD oferecidos a alunos não contam como vaga de tutor.
  Professor EBTT de Instituto Federal vai para "Demais concursos".
- **Prazo**: só vale uma data que esteja na mesma frase de "inscrição/prazo" e que não seja de outra etapa
  (resultado, prova, homologação, atuação, diploma…). Um post com vários programas mostra o último prazo
  e avisa "N prazos: o 1º fecha em…". Quando o texto não traz data, o cartão mostra "prazo no edital".
- **UF**: sigla na instituição (SEDUC-SP, Aroeiras - PB), tabela de siglas de universidades e institutos
  (UFMA → MA, IFRN → RN), programas em rede nacional e órgãos federais → Nacional; por último, o estado
  citado no texto.

Tudo isso é lido automaticamente do texto do blog: **confirme sempre no edital oficial** antes de se inscrever.

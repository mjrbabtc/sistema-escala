# Sistema Web de Gestão de Escalas 5x2 (HTML, CSS, JS + Supabase)

## Como configurar e rodar

1. **Crie um projeto no Supabase:** Acesse [supabase.com](https://supabase.com/) e crie um novo projeto.
2. **Crie as tabelas no banco:** No painel do Supabase, acesse **SQL Editor**, cole o conteúdo do arquivo `schema.sql` e clique em **Run**.
3. **Configure as chaves de acesso:** No painel do Supabase, acesse **Project Settings > API**, copie a `Project URL` e a chave `anon public` e cole no arquivo `js/supabaseClient.js`.
4. **Execute o sistema:** Abra o arquivo `index.html` no navegador (recomendado usar a extensão *Live Server* do VS Code).

## Estrutura de Arquivos
- `index.html`: Interface principal (Escala Semanal, Colaboradores, Empresas e Modal de Turnos).
- `css/style.css`: Estilos responsivos (Desktop, Mobile e Impressão A4 Paisagem).
- `js/supabaseClient.js`: Conexão com o banco de dados Supabase.
- `js/calculations.js`: Cálculos de horas líquidas, saldo, metas e alertas trabalhistas/operacionais.
- `js/app.js`: Regras de interface, CRUD no banco e renderização da grade.
- `schema.sql`: Script SQL completo para criação das tabelas no Supabase.

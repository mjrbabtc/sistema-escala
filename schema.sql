-- 1. Tabela de Empresas / Lojas
CREATE TABLE empresas (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT NOT NULL,
  abertura_seg_sab TIME NOT NULL DEFAULT '08:00',
  fechamento_seg_sab TIME NOT NULL DEFAULT '20:00',
  abertura_dom TIME NOT NULL DEFAULT '08:00',
  fechamento_dom TIME NOT NULL DEFAULT '14:00',
  meta_semanal_minutos INTEGER NOT NULL DEFAULT 2520, -- 42h00 = 2520 min
  desconto_feriado_minutos INTEGER NOT NULL DEFAULT 504, -- 8h24 = 504 min
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Tabela de Colaboradores
CREATE TABLE colaboradores (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id UUID REFERENCES empresas(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  funcao TEXT NOT NULL, -- Ex: 'VENDEDORA', 'GERENTE'
  meta_individual_minutos INTEGER NOT NULL DEFAULT 2520, -- Permite exceções (ex: 32h = 1920 min)
  ativo BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Tabela de Semanas de Escala (Cabeçalho da semana)
CREATE TABLE escalas_semanais (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id UUID REFERENCES empresas(id) ON DELETE CASCADE,
  data_inicio DATE NOT NULL, -- Sempre a segunda-feira da semana (ex: '2026-12-14')
  observacoes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(empresa_id, data_inicio)
);

-- 4. Tabela de Turnos Diários (Células da grade)
CREATE TABLE turnos_diarios (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  escala_id UUID REFERENCES escalas_semanais(id) ON DELETE CASCADE,
  colaborador_id UUID REFERENCES colaboradores(id) ON DELETE CASCADE,
  data_dia DATE NOT NULL,
  tipo_status TEXT NOT NULL CHECK (tipo_status IN ('TRABALHA', 'DOBRA', 'FOLGA', 'FERIADO')),
  hora_entrada TIME, -- Nulo se for FOLGA ou FERIADO
  hora_saida TIME,   -- Nulo se for FOLGA ou FERIADO
  intervalo_minutos INTEGER DEFAULT 0, -- Ex: 60 para 'almoço 1h', 0 para 'sem almoço'
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(escala_id, colaborador_id, data_dia)
);

-- 5. Tabela de Horários Especiais / Feriados por Loja (Ex: 24/12 e 31/12)
CREATE TABLE horarios_especiais (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id UUID REFERENCES empresas(id) ON DELETE CASCADE,
  data_especial DATE NOT NULL,
  fechada BOOLEAN DEFAULT FALSE, -- TRUE para 25/12 e 01/01
  abertura TIME,
  fechamento TIME,
  descricao TEXT, -- Ex: 'Véspera de Natal'
  UNIQUE(empresa_id, data_especial)
);

-- Desativar RLS temporariamente para testes rápidos (opcional: configurar políticas Auth depois)
ALTER TABLE empresas DISABLE ROW LEVEL SECURITY;
ALTER TABLE colaboradores DISABLE ROW LEVEL SECURITY;
ALTER TABLE escalas_semanais DISABLE ROW LEVEL SECURITY;
ALTER TABLE turnos_diarios DISABLE ROW LEVEL SECURITY;
ALTER TABLE horarios_especiais DISABLE ROW LEVEL SECURITY;

-- =====================================================================
-- 6. Férias de Colaboradores
-- =====================================================================
CREATE TABLE ferias (
  id             UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  colaborador_id UUID NOT NULL REFERENCES colaboradores(id) ON DELETE CASCADE,
  data_inicio    DATE NOT NULL,
  data_fim       DATE NOT NULL,
  observacao     TEXT,
  created_at     TIMESTAMPTZ DEFAULT NOW(),
  CHECK (data_fim >= data_inicio)
);

ALTER TABLE ferias DISABLE ROW LEVEL SECURITY;

-- =====================================================================
-- 6. Perfis de Usuário (vinculados ao Supabase Auth)
-- =====================================================================
-- Execute este bloco no SQL Editor do Supabase após habilitar Auth.
--
-- Para criar um usuário:
--   1. No painel Supabase > Authentication > Users > Add User
--   2. Insira e-mail e senha
--   3. Copie o UUID gerado e insira na tabela abaixo com o perfil desejado
--
-- Perfis disponíveis: 'admin' | 'usuario'

CREATE TABLE perfis_usuario (
  id          UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id     UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  perfil      TEXT NOT NULL CHECK (perfil IN ('admin', 'usuario')) DEFAULT 'usuario',
  nome_exibicao TEXT,
  email       TEXT,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- RLS: cada usuário lê apenas o próprio perfil; somente admins gerenciam
ALTER TABLE perfis_usuario ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Usuário lê próprio perfil"
  ON perfis_usuario FOR SELECT
  USING (auth.uid() = user_id);

-- Exemplo de inserção de um admin (substitua o UUID pelo gerado no Auth):
-- INSERT INTO perfis_usuario (user_id, perfil, nome_exibicao)
-- VALUES ('00000000-0000-0000-0000-000000000000', 'admin', 'Administrador');

-- Exemplo de inserção de um usuário comum:
-- INSERT INTO perfis_usuario (user_id, perfil, nome_exibicao)
-- VALUES ('00000000-0000-0000-0000-000000000001', 'usuario', 'João Silva');

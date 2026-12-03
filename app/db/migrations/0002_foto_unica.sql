-- Foto de uso único: uma foto_chave (objeto no R2) só pode estar ligada a UMA despesa.
-- Sem isto, apagar uma despesa removeria do R2 a foto de outra que apontava para a mesma chave.
-- Parcial: despesas sem foto (NULL) não entram. Ao apagar a despesa, foto_chave vira NULL e a chave sai do índice.
CREATE UNIQUE INDEX ux_despesas_foto_chave ON despesas (foto_chave) WHERE foto_chave IS NOT NULL;

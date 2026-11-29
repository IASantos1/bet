# Avaliação global — BET62

> Última atualização: 2026-11-29 · 557 testes automáticos, todos verdes.

**Veredito:** sistema sólido e bem arquitetado, com regras de negócio e bloqueios ao nível de uma casa de apostas real. As melhorias recomendadas são sobretudo de **compliance e robustez**, não correções de bugs.

---

## 1. Registo & KYC — ✅ Forte
- Idade mínima **18** (bloqueia menores); **NIF** validado (9 dígitos, rejeita placeholders); campos de identidade obrigatórios (CC/passaporte, morada, nacionalidade).
- **Email duplicado** bloqueado; **domínios reservados** (`@example.com`…) recusados em produção.
- **KYC** com estados (não enviado / pendente / validado / rejeitado); documentos validados pelo admin.
- ⚠️ Sugestão: considerar **verificação de email/telemóvel** antes do 1.º depósito.

## 2. Autenticação & segurança — ✅ Forte
- Cookies **httpOnly + SameSite + Secure** (produção), **HSTS**, `X-Frame-Options`, `nosniff`, **CSP** restrita.
- **Rate limit** no login (10/15min) e registo (10/h).
- **2FA (TOTP)** para administradores; password mín. 8 (scrypt).
- ⚠️ Sugestão: **tornar o 2FA obrigatório** para todos os admins.

## 3. Bloqueios — ✅ Muito completo
Banido (`banned_at`), autoexclusão (`excluded_until`), promoções bloqueadas (`promo_blocked`), sanções (AML), manutenção (jogadores veem fechado, admin não). Aplicados em apostas, depósito, casino e afiliado.

## 4. Depósitos — ✅ Bom
Bloqueado em autoexclusão; respeita limites de depósito do jogador. Vários fornecedores (EuPago, Revolut, Stripe) com webhooks idempotentes.

## 5. Levantamentos — ✅ Muito forte (ponto alto)
- **KYC validado obrigatório**; sanções em revisão bloqueiam.
- **Só 1 levantamento pendente** de cada vez.
- **Tem de ganhar uma aposta feita depois do último depósito** (anti-lavagem/abuso de bónus).
- **Bónus ativo** cancelado ao levantar (com aviso).
- Pagamento instantâneo até ao limite; acima disso, decisão da equipa (Revolut auto-payout quando configurado).

## 6. Jogo responsável — ✅ Presente
Autoexclusão, limites de depósito (mais apertados de imediato, afrouxam após 24h), limites de aposta.
- ⚠️ Sugestão: limites de **perda/tempo de sessão** e link visível de "Jogo Responsável" no rodapé.

## 7. Bónus & promoções — ✅ Bom
Rollover, odds mínimas, validade, caps; boas-vindas (free spins), 1.ª aposta protegida, raspadinha/giro (dias úteis, 1×/semana, probabilidades no servidor). Afiliados por **NGR (perda, só desporto)**.

## 8. Casino / Free Spins — ✅ Bom
Free spins com valor/conversão e wagering, uma campanha ativa de cada vez; catálogo em cache (stale-while-revalidate).

## 9. Admin — ✅ Muito completo
Utilizadores, KYC, carteira, levantamentos, promoções, afiliados, saúde WinHouse, alertas (sino + push), limpeza de contas-teste. Acesso por `role='admin'` + 2FA.

## 10. Páginas (frontend) — ✅ Coeso
SPA única, CSP estrita (sem estilos/handlers inline), tema claro/escuro por hora, PWA instalável, banners dinâmicos.

---

## Recomendações priorizadas

| Prioridade | Ação |
|---|---|
| 🔴 Alta | Tornar o **2FA obrigatório** para todos os admins |
| 🔴 Alta | **Verificação de email** no registo antes do 1.º depósito |
| 🟡 Média | Limites de **perda/sessão** + página de **Jogo Responsável** no rodapé |
| 🟡 Média | Páginas de **Termos, Privacidade e Política de Bónus** acessíveis (compliance) |
| 🟢 Baixa | **Captcha** no registo/login se o spam de bots aumentar |
| 🟢 Baixa | **Logs de auditoria** de ações de admin (quem creditou/baniu/liquidou) |

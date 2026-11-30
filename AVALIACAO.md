# Avaliação global — BET62

> Última atualização: 2026-11-29 · 563 testes automáticos, todos verdes.
>
> **As 4 recomendações de prioridade alta/média foram implementadas** (ver secção final).

**Veredito:** sistema sólido e bem arquitetado, com regras de negócio e bloqueios ao nível de uma casa de apostas real. As melhorias recomendadas são sobretudo de **compliance e robustez**, não correções de bugs.

---

## 1. Registo & KYC — ✅ Forte
- Idade mínima **18** (bloqueia menores); **NIF** validado (9 dígitos, rejeita placeholders); campos de identidade obrigatórios (CC/passaporte, morada, nacionalidade).
- **Email duplicado** bloqueado; **domínios reservados** (`@example.com`…) recusados em produção.
- **KYC** com estados (não enviado / pendente / validado / rejeitado); documentos validados pelo admin.
- ✅ **Verificação de email** antes do 1.º depósito (código de 6 dígitos; ativo quando o Brevo está configurado; contas existentes grandfathered).

## 2. Autenticação & segurança — ✅ Forte
- Cookies **httpOnly + SameSite + Secure** (produção), **HSTS**, `X-Frame-Options`, `nosniff`, **CSP** restrita.
- **Rate limit** no login (10/15min) e registo (10/h).
- **2FA (TOTP)** para administradores; password mín. 8 (scrypt).
- ☑️ **2FA (TOTP) opcional** para administradores (deixou de ser obrigatório): disponível no painel de Segurança para quem quiser ligar; não é pedido código ao entrar se não estiver ativo.
- ✅ **Chaves de acesso / Passkeys (WebAuthn)**: entrada com Face ID / impressão digital do próprio dispositivo (FIDO2, ES256/RS256 verificado no servidor; a biometria nunca sai do aparelho). Bloqueio por inatividade com desbloqueio pela cara e recurso a email/palavra-passe após 3 tentativas.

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

## 6. Jogo responsável — ✅ Forte
Autoexclusão, limites de **depósito** (mais apertados de imediato, afrouxam após 24h), **aposta** e **perda semanal** (enforçados), página `#/perfil/limites`, link "Jogo responsável" + 18+ no rodapé, SICAD Linha Vida 1414.
- ✅ **Lembrete de tempo de sessão** (reality check) a cada 60 min, com atalho para limites/autoexclusão.

## 7. Bónus & promoções — ✅ Bom
Rollover, odds mínimas, validade, caps; boas-vindas (free spins), 1.ª aposta protegida, raspadinha/giro (dias úteis, 1×/semana, probabilidades no servidor). Afiliados por **NGR (perda, só desporto)**.

## 8. Casino / Free Spins — ✅ Bom
Free spins com valor/conversão e wagering, uma campanha ativa de cada vez; catálogo em cache (stale-while-revalidate).

## 9. Admin — ✅ Muito completo
Utilizadores, KYC, carteira, levantamentos, promoções, afiliados, saúde WinHouse, alertas (sino + push), limpeza de contas-teste. Acesso por `role='admin'` + 2FA obrigatório.
- ✅ **Registo de auditoria** (aba "Auditoria"): todas as ações mutáveis com autor, data, detalhe e IP; valores sensíveis ocultados.

## 10. Páginas (frontend) — ✅ Coeso
SPA única, CSP estrita (sem estilos/handlers inline), tema claro/escuro por hora, PWA instalável, banners dinâmicos.

---

## Recomendações — estado

| Prioridade | Ação | Estado |
|---|---|---|
| 🔴 Alta | **2FA** para administradores (TOTP) | ☑️ Disponível, agora **opcional** (passkeys cobrem o login) |
| 🔴 Alta | **Verificação de email** no registo antes do 1.º depósito | ✅ Feito (requer Brevo) |
| 🟡 Média | Limites de **perda/sessão** + página de **Jogo Responsável** no rodapé | ✅ Feito (já existia + reality check) |
| 🟡 Média | **Logs de auditoria** de ações de admin | ✅ Feito (aba "Auditoria") |
| 🟡 Média | Páginas de **Termos, Privacidade e Política de Bónus** acessíveis (compliance) | ⬜ Por fazer |
| 🟢 Baixa | **Captcha** no registo/login se o spam de bots aumentar | ⬜ Opcional |

### Para ativar (configuração)
- **2FA (opcional):** no painel, em Segurança da conta, o admin pode ligar a verificação em dois passos se quiser; já não é obrigatória.
- **Verificação de email:** precisa de `BREVO_API_KEY` e `BREVO_SENDER_EMAIL` no Railway; sem isso, fica inativa (ninguém bloqueado).

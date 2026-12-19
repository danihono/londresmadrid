# Partiu · Madrid → Londres

App da nossa viagem de novembro. Funciona no celular, pode ser instalado na tela inicial e funciona sem internet.

- **Explorar:** Pontos turísticos, Passeios, Mercados de Natal, Restaurantes e One Direction.
  - Cada lugar mostra o endereço (abre no Google Maps), o horário, a entrada (com o valor em R$), fotos, informações, comidas típicas, "mais lugares" dentro dele e o bloquinho de anotações.
- **Mapa:** todos os pontos com cores por categoria e "onde estou".
  - O modo **Dia** mostra os lugares do roteiro numerados, na ordem.
- **Roteiro:** uma linha do tempo por dia, com atividades e trajetos de metrô em que a linha aparece na cor oficial.
  - Tocar numa atividade abre a página do lugar.
- **Ajustes:** sincronização, datas, cotação, modo escuro, baixar fotos para usar offline e backup.

## Instalar no celular

- **iPhone (Safari):** abra o link → botão Compartilhar → **Adicionar à Tela de Início**.
- **Android (Chrome):** abra o link → menu ⋮ → **Instalar app**.

Antes de viajar, com Wi-Fi, abra **Ajustes → Baixar todas as fotos**. Depois passeie pelo mapa de Madrid e de Londres: as regiões que vocês abrirem ficam guardadas para usar offline.

## Ligar a sincronização entre os dois celulares (Firebase)

Sem isso, o app funciona normalmente, mas cada celular guarda só as próprias anotações. O plano grátis (Spark) é suficiente. Não tem login: os dois celulares usam o mesmo **código da viagem**.

1. Em <https://console.firebase.google.com>, crie um projeto. O Google Analytics não é necessário.
2. **Adicione um app Web** (ícone `</>`). Copie o objeto `firebaseConfig` e cole em `js/firebase-config.js`.
3. Crie o banco:
   1. Abra **Firestore Database → Criar banco de dados**. Pode escolher o modo de produção e a região `southamerica-east1` (São Paulo).
   2. Na aba **Regras**, cole o conteúdo de `firestore.rules` e publique.
4. No app, num dos celulares, abra **Ajustes → Sincronização → Criar código da viagem** e toque em **Enviar** para mandar o código ao outro celular.
5. No outro celular, abra **Ajustes → Sincronização → Já tenho um código**, cole o código e toque em **Conectar**.

O que cada celular já tinha é juntado na viagem compartilhada. Quando os dois editam a mesma coisa, vale a edição mais recente de cada campo.

Não é preciso ativar o Authentication. Se o login por e-mail/senha já estiver ativado, pode deixar como está, porque o app não usa.

**Segurança:** o `firebaseConfig` pode ficar no repositório público, porque ele é público por natureza. Quem protege a viagem é o código:

- São 20 letras e números aleatórios, criados no celular. O código nunca vai para o repositório.
- As regras não deixam listar as viagens.
- As regras não deixam apagar nada.
- Quem tem o código vê e edita a viagem, então mande-o só para quem vai junto.

**Fotos:** as fotos que vocês tiram ficam no próprio Firestore, comprimidas (cerca de 300 KB cada). O 1 GB grátis comporta cerca de 2.000 fotos.

## Como funciona por dentro

- Site estático (HTML, CSS e JavaScript), sem etapa de compilação, publicado pelo GitHub Pages.
- O conteúdo base fica em `data/london.json` e `data/madrid.json`, e as fotos em `img/`.
- Tudo que vocês mudam no app fica salvo no aparelho (IndexedDB), por cima do conteúdo base. Quando eu atualizo o conteúdo, nada do que vocês fizeram se perde.
- Cada campo guarda a hora em que foi alterado. Na sincronização, a alteração mais recente vence, campo por campo.
- `sw.js` é o service worker. **Ao publicar uma versão nova, mude `VERSION` em `sw.js`** para os celulares perceberem a atualização.

### Rodar localmente

```bash
python3 -m http.server 8000
# abra http://localhost:8000
```

## Créditos

- As fotos dos PDFs são de vocês. As demais vêm do [Wikimedia Commons](https://commons.wikimedia.org), e o autor e a licença aparecem ao tocar em cada foto.
- Mapa: © [OpenStreetMap](https://www.openstreetmap.org/copyright), com [Leaflet](https://leafletjs.com) (BSD-2). Não precisa de chave. Para usar o estilo do CARTO, que desde 2026 exige chave, coloque uma chave grátis em `js/map-config.js`.
- Fontes da marca Partiu: Inter Tight, DM Serif Display e JetBrains Mono (SIL Open Font License; as licenças estão em `vendor/fonts`).
- Ícones: [Lucide](https://lucide.dev) (licença ISC, em `vendor/lucide/LICENSE`).
- Firebase JS SDK (Apache-2.0).
- Preços, horários e datas dos mercados de Natal são da temporada 2026. Confirmem perto da viagem.

// DOČASNE: id pre kanály a správy vytvorené len v prehliadači.
// Keď ich bude vytvárať backend, id dostanú z databázy a tento súbor sa zmaže.
let seq = 0
export const nextId = () => ++seq

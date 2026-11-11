// Id pre lokálne (systémové) správy vytvorené len v prehliadači: výstup /list, /help,
// "vytvoril kanál" a pod. Správy zo servera majú číselné id z databázy, preto majú
// lokálne id predponu "local-", aby sa s nimi nikdy nezhodovali (kľúče v zozname správ).
let seq = 0
export const nextId = () => `local-${++seq}`

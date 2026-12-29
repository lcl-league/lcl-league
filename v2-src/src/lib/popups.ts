// Pages where an automatic pop-up must never interrupt (live auction, match, quiz, games, poster studio)
export const busyPage = () => /#\/(auction-center\/|match-room\/|quiz|arena\/c\/|play|studio\/)/.test(location.hash);

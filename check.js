try {
  require('./js/deckbuilder.js');
  console.log('Syntax OK');
} catch(e) {
  console.log('Error:', e.message);
}

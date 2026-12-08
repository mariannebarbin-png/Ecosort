/*
 * Runs right after the A-Frame CDN script tag. If the CDN was blocked
 * (school network, offline demo), load the identical local copy instead.
 * document.write is used on purpose: it is the only way to load a script
 * synchronously here, so A-Frame is ready before js/main.js runs.
 */
if (!window.AFRAME) {
  document.write('<script src="vendor/aframe-v1.8.0.min.js"><\/script>');
}

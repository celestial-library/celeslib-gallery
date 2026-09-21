export default {
  fetch(request, env) {
    console.log(env);
    return new Response("OK");
  }
}

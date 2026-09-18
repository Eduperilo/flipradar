/** One origin-wide lock: localStorage stores the entire portfolio in one key. */
export async function withDemoLock<T>(action: () => T | Promise<T>): Promise<T> {
  if (typeof navigator === "undefined" || !navigator.locks) {
    throw new Error(
      "Este navegador não permite salvar a demonstração com segurança entre abas. Use um navegador atualizado em HTTPS ou localhost.",
    );
  }
  return navigator.locks.request("flipradar:demo:portfolio", { mode: "exclusive" }, action);
}

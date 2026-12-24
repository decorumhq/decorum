import { $ } from "./dom.js";

/* The dialog for copying a conversation as a test, an eval or a log. */

const kinds = {
  test: ["As a test", "This replays the conversation without a model, so you can use it to test your rules. Save it in a file that ends in .test.ts."],
  eval: ["As an eval", "This sends the same messages to a real model again and checks the result. Add it to the list in evals.ts."],
  log: ["Log for a bug report", "Everything that happened, step by step, including every message word for word. Secret facts are left out, but read through it before you share it."],
};

export function showDraft(what, written) {
  const [title, about] = kinds[what];
  $("#draft-title").textContent = title;
  $("#draft-about").textContent = about;
  $("#draft-text").value = written;
  $("#copy").textContent = "Copy";
  $("#draft").showModal();
  // Without this, the cursor would be at the end of the text.
  $("#draft-text").setSelectionRange(0, 0);
  $("#draft-text").scrollTop = 0;
}

$("#copy").addEventListener("click", async () => {
  $("#draft-text").select();
  try {
    await navigator.clipboard.writeText($("#draft-text").value);
    $("#copy").textContent = "Copied";
  } catch {
    $("#copy").textContent = "Press Ctrl+C or ⌘C";
  }
});

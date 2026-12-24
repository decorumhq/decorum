/*
 * The connection to the process that runs the conversation. It receives news from a stream, and sends each report with a POST
 * request. A page can have several runs, one after the other, because a new process starts when a file changes.
 */

export class Connection {
  #source;
  #talk;
  #run = 0;
  /** Reports are sent one at a time, so that they arrive in the right order. */
  #posts = Promise.resolve();
  /** How many reports of this run have been sent. */
  sent = 0;
  #on;

  /** `on` has a callback for each kind of news, and `lost`, which is called when there's no connection. */
  constructor(on) {
    this.#on = on;
  }

  open(agent) {
    this.close();
    this.#source = new EventSource(`/talk?${new URLSearchParams({ agent })}`);
    this.#source.onmessage = ({ data }) => {
      const { run, kind, ...news } = JSON.parse(data);
      if (kind === "run") {
        this.#talk = news.talk;
        this.#run = run;
        this.sent = 0;
      }
      this.#on[kind]?.(news);
    };
    this.#source.onerror = ({ target }) => {
      this.#on.lost();
      // Most browsers reconnect automatically, which starts a new run. For those that give up, we do it.
      if (target.readyState === EventSource.CLOSED) setTimeout(() => target === this.#source && this.open(agent), 1000);
    };
  }

  close() {
    this.#source?.close();
  }

  report(report) {
    const body = JSON.stringify({ talk: this.#talk, run: this.#run, n: ++this.sent, ...report });
    this.#posts = this.#posts.then(() => fetch("/report", { method: "POST", body })).then((response) => {
      if (response.status === 413) this.#on.note({ text: "That message is too long. The limit is 20,000 characters." });
    }, () => this.#on.lost());
  }
}

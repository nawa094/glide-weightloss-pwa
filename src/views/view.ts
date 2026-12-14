export interface View {
  /** Return the tab's HTML. Called on every render. */
  render(): string;
  /** Wire up event handlers after the HTML is in the page. */
  mount?(root: HTMLElement): void;
}

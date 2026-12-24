interface Booking {
  readonly id: string;
  readonly guests: number;
  readonly day: string;
  readonly time: string;
}

/** A placeholder for your own system. This one only keeps a list. Yours would call an API or a database. */
export const diary = {
  bookings: [] as Booking[],

  async freeTimes(_day: string): Promise<string[]> {
    return ["6 PM", "8:30 PM"];
  },

  async book(id: string, guests: number, day: string, time: string): Promise<void> {
    this.bookings.push({ id, guests, day, time });
  },
};

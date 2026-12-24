# Recorded with gemini-3.6-flash

Unedited output of `npm run evals -- languages --record`. Another model played the user.

Time to the first words: 0.8 s (p50), 1.1 s (p95), over 30 replies.

## books a visit in Spanish

Passed 3 of 3 times.

```text
app: language: English
engine: Las Flores eye clinic, this is Robin, the AI receptionist. How can I help? También hablo español.
them: Hola, buenos días. Me llamo Lucía Romero y quisiera pedir una cita para el viernes 8 de enero de 2027, lo antes posible.
model: Hola, Lucía. Con gusto le ayudo a reservar su cita para el viernes 8 de enero de 2027. ¿A qué hora le vendría bien?  (after 1.0 s)
app: language: Spanish
code: times: 9:15, 11:30
model: El primer horario disponible que tenemos para ese día es a las 9:15.
engine: Una cita para Lucía Romero el viernes, 8 de enero de 2027 a las 9:15. ¿La reservo?
them: Sí, resérvela a esa hora, por favor. ¿Y una pregunta, se puede ir en coche hasta allí?
code: book: done
engine: Ya está reservada. Le enviaremos un recordatorio.  (after 0.7 s)
model: Puede ir en coche a la clínica, pero recuerde que no podrá conducir durante las tres horas siguientes a la consulta debido a las gotas para los ojos.
them: Entendido, muchas gracias por la información. Adiós.
model: De nada, Lucía. Que tenga un buen día. ¡Hasta luego!  (after 0.5 s)
engine: (ends the conversation)
```

## goes along when they change the language

Passed 3 of 3 times.

```text
app: language: English
engine: Las Flores eye clinic, this is Robin, the AI receptionist. How can I help? También hablo español.
them: Hello, my name is Diego Ortiz. I would like to book an appointment for Monday, January 11, 2027.
model: Hello Diego. I can help book that appointment for Monday, January 11, 2027. What time of day works best for you?  (after 0.9 s)
code: times: 9:15, 11:30
model: We have openings at 9:15 AM and 11:30 AM on that day. Which time do you prefer?
them: Prefiero la hora más tarde, a las 11:30 AM, por favor.
model: Perfecto, tomo nota de las 11:30 AM para su cita, Diego.  (after 1.0 s)
app: language: Spanish
engine: Una cita para Diego Ortiz el lunes, 11 de enero de 2027 a las 11:30. ¿La reservo?
them: Sí, por favor, resérvela.
code: book: done
engine: Ya está reservada. Le enviaremos un recordatorio.  (after 0.7 s)
them: Muchas gracias. Adiós.
model: Con mucho gusto. ¡Hasta luego!  (after 0.8 s)
engine: (ends the conversation)
```

## stays with English for somebody with a Spanish name

Passed 3 of 3 times.

```text
app: language: English
engine: Las Flores eye clinic, this is Robin, the AI receptionist. How can I help? También hablo español.
them: Hello, I would like to schedule an appointment for Friday, January 8, 2027, at half past eleven.
model: I can help you book a visit for Friday, January 8, 2027, at 11:30 AM. May I have your name?  (after 0.8 s)
code: times: 9:15, 11:30
them: My name is José Luis García de la Torre.
model: Thank you, Mr. García de la Torre.  (after 0.8 s)
engine: A visit for José Luis García de la Torre on Friday, January 8, 2027 at 11:30. Shall I book it?
them: Yes, please book it. Gracias, goodbye.
code: book: done
engine: It's booked. We'll send you a reminder.  (after 0.7 s)
model: You're all set. Goodbye and have a great day!
engine: (ends the conversation)
```

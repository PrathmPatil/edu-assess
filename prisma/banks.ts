export type BankMcq = {
  stem: string
  correct: string
  wrong: [string, string, string]
  explanation: string
}

export type BankWritten = {
  stem: string
  answerKey: string
  explanation: string
  marks: number
  rubric?: { name: string; maximumMarks: number; detail: string }[]
}

export const physicsBank = {
  topic: {
    chapter: "Motion",
    title: "Motion in a straight line",
    learningOutcome:
      "Distinguish distance and displacement, interpret motion graphs, and use the equations of uniformly accelerated motion.",
  },
  mcq: [
    {
      stem: "The slope of a distance–time graph for uniform motion represents",
      correct: "constant speed",
      wrong: ["acceleration", "force", "displacement"],
      explanation: "A straight distance–time line has a constant slope, which is speed.",
    },
    {
      stem: "A body with zero acceleration is",
      correct: "at rest or moving with uniform velocity",
      wrong: ["always speeding up", "always moving in a circle", "losing mass"],
      explanation: "Zero acceleration means velocity is not changing.",
    },
    {
      stem: "The SI unit of acceleration is",
      correct: "m/s²",
      wrong: ["m/s", "km/h", "newton"],
      explanation: "Acceleration is change in velocity per unit time.",
    },
    {
      stem: "A runner completes one lap of a 400 m track. The displacement is",
      correct: "0 m",
      wrong: ["400 m", "800 m", "200 m"],
      explanation: "The runner is back at the start, so the change in position is zero.",
    },
    {
      stem: "The area under a velocity–time graph equals",
      correct: "displacement",
      wrong: ["acceleration", "mass", "force"],
      explanation: "Area has the dimensions of velocity × time, which is displacement.",
    },
    {
      stem: "The equation v = u + at applies when",
      correct: "acceleration is uniform",
      wrong: ["the path is always circular", "mass is changing", "speed is zero only"],
      explanation: "The three equations of motion assume constant acceleration.",
    },
    {
      stem: "A car travels 3 km east and then 4 km north. The magnitude of displacement is",
      correct: "5 km",
      wrong: ["7 km", "1 km", "12 km"],
      explanation: "Displacement is the straight-line result, √(3² + 4²) = 5 km.",
    },
    {
      stem: "Negative acceleration is also called",
      correct: "retardation",
      wrong: ["velocity", "momentum", "distance"],
      explanation: "Retardation means the velocity is decreasing.",
    },
    {
      stem: "A body starts from rest with uniform acceleration a. Distance travelled in time t is",
      correct: "½at²",
      wrong: ["at", "ut", "v/t"],
      explanation: "With u = 0, s = ut + ½at² becomes ½at².",
    },
    {
      stem: "Speed differs from velocity because speed",
      correct: "is a scalar and ignores direction",
      wrong: ["can be negative", "is always zero", "is measured in newtons"],
      explanation: "Speed has magnitude only. Velocity has magnitude and direction.",
    },
  ] satisfies BankMcq[],
  short: [
    {
      marks: 3,
      stem: "A bus starts from rest and reaches 20 m/s in 10 s. Find its acceleration.",
      answerKey: "2 m/s²",
      explanation: "a = (v − u) / t = (20 − 0) / 10 = 2 m/s².",
    },
    {
      marks: 3,
      stem: "Distinguish distance and displacement, using one lap of a 400 m track as the example.",
      answerKey:
        "Distance is the path length and is 400 m. Displacement is the change in position and is 0 because the runner returns to the start.",
      explanation: "Distance is scalar path length. Displacement is the straight-line change and can be zero.",
    },
    {
      marks: 3,
      stem: "Define uniform velocity and uniform acceleration.",
      answerKey:
        "Uniform velocity means equal displacement in equal intervals of time along a straight line. Uniform acceleration means equal change in velocity in equal intervals of time.",
      explanation: "Both definitions depend on equal changes in equal times.",
    },
  ] satisfies BankWritten[],
  long: [
    {
      marks: 5,
      stem: "State the three equations of motion for constant acceleration, naming the symbols. A scooter moving at 10 m/s accelerates at 2 m/s² for 5 s. Find the distance travelled.",
      answerKey:
        "v = u + at, s = ut + ½at², and v² = u² + 2as. u is initial velocity, v is final velocity, a is acceleration, s is displacement, and t is time. s = 10×5 + ½×2×25 = 75 m.",
      explanation: "State the equations, then substitute u = 10, a = 2, t = 5.",
      rubric: [
        {
          name: "Equations and symbols",
          maximumMarks: 2,
          detail: "States v = u + at, s = ut + ½at², v² = u² + 2as and names the symbols.",
        },
        {
          name: "Substitution",
          maximumMarks: 2,
          detail: "Uses u = 10 m/s, a = 2 m/s² and t = 5 s in the distance equation.",
        },
        {
          name: "Result and unit",
          maximumMarks: 1,
          detail: "Distance is 75 m.",
        },
      ],
    },
    {
      marks: 5,
      stem: "Explain what the slope and the area of a velocity–time graph represent. A graph rises uniformly from 0 to 12 m/s in 6 s. Find the acceleration and the displacement.",
      answerKey:
        "Slope is acceleration and area is displacement. Acceleration = 12/6 = 2 m/s². Displacement = ½×6×12 = 36 m.",
      explanation: "Slope = Δv/Δt. Area of the triangle is the displacement.",
      rubric: [
        {
          name: "Graph meaning",
          maximumMarks: 2,
          detail: "Slope represents acceleration and area represents displacement.",
        },
        {
          name: "Acceleration",
          maximumMarks: 2,
          detail: "a = 12/6 = 2 m/s².",
        },
        {
          name: "Displacement",
          maximumMarks: 1,
          detail: "Area = 36 m.",
        },
      ],
    },
  ] satisfies BankWritten[],
}

export const mathsBank = {
  topic: {
    chapter: "Polynomials",
    title: "Zeroes and factors",
    learningOutcome:
      "Identify the degree of a polynomial, find zeroes, and use the factor theorem and the relationship between zeroes and coefficients.",
  },
  mcq: [
    {
      stem: "The degree of 4x³ − x + 7 is",
      correct: "3",
      wrong: ["4", "1", "7"],
      explanation: "The highest power of x is 3.",
    },
    {
      stem: "A polynomial of degree 1 is called",
      correct: "linear",
      wrong: ["quadratic", "cubic", "constant"],
      explanation: "Degree 1 polynomials are linear.",
    },
    {
      stem: "The zero of p(x) = 2x − 6 is",
      correct: "3",
      wrong: ["2", "6", "−3"],
      explanation: "2x − 6 = 0 gives x = 3.",
    },
    {
      stem: "If p(2) = 0, then",
      correct: "x − 2 is a factor of p(x)",
      wrong: ["x + 2 is a factor of p(x)", "the degree is 2", "p(x) is constant"],
      explanation: "The factor theorem says x − a is a factor when p(a) = 0.",
    },
    {
      stem: "A quadratic polynomial has at most",
      correct: "2 zeroes",
      wrong: ["1 zero", "3 zeroes", "4 zeroes"],
      explanation: "A polynomial of degree n has at most n zeroes.",
    },
    {
      stem: "The graph of a quadratic polynomial is a",
      correct: "parabola",
      wrong: ["straight line", "circle", "pair of parallel lines"],
      explanation: "y = ax² + bx + c graphs as a parabola.",
    },
    {
      stem: "The zeroes of x² − 5x + 6 are",
      correct: "2 and 3",
      wrong: ["5 and 6", "−2 and −3", "1 and 6"],
      explanation: "x² − 5x + 6 = (x − 2)(x − 3).",
    },
    {
      stem: "The sum of the zeroes of x² − 7x + 10 is",
      correct: "7",
      wrong: ["10", "−7", "3"],
      explanation: "For x² − (sum)x + product, the sum of zeroes is 7.",
    },
    {
      stem: "The product of the zeroes of x² − 7x + 10 is",
      correct: "10",
      wrong: ["7", "−10", "3"],
      explanation: "The constant term is the product of the zeroes.",
    },
  ] satisfies BankMcq[],
  short: [
    {
      marks: 3,
      stem: "Find the zeroes of x² − 5x + 6 and verify the relationship with the coefficients.",
      answerKey:
        "Zeroes are 2 and 3. Sum 5 equals the coefficient of x with sign changed. Product 6 equals the constant term.",
      explanation: "Factorise, then compare sum and product with coefficients.",
    },
    {
      marks: 3,
      stem: "Use the factor theorem to check whether x − 1 is a factor of x³ − 3x² + 3x − 1.",
      answerKey: "p(1) = 1 − 3 + 3 − 1 = 0, so x − 1 is a factor.",
      explanation: "A zero value at x = 1 proves the factor.",
    },
  ] satisfies BankWritten[],
  long: [
    {
      marks: 5,
      stem: "State the factor theorem and factorise x³ − 6x² + 11x − 6 completely.",
      answerKey:
        "If p(a) = 0 then x − a is a factor. p(1) = 0, so x − 1 is a factor. Division gives x² − 5x + 6 = (x − 2)(x − 3). The factorisation is (x − 1)(x − 2)(x − 3).",
      explanation: "Test a factor, divide, then factor the quadratic.",
      rubric: [
        {
          name: "Factor theorem",
          maximumMarks: 1,
          detail: "States that p(a) = 0 implies x − a is a factor.",
        },
        {
          name: "First factor",
          maximumMarks: 2,
          detail: "Shows p(1) = 0 and takes out x − 1.",
        },
        {
          name: "Complete factorisation",
          maximumMarks: 2,
          detail: "Reaches (x − 1)(x − 2)(x − 3).",
        },
      ],
    },
  ] satisfies BankWritten[],
}

export const scienceBank = {
  topics: [
    {
      chapter: "Crop production",
      title: "Crop production and management",
      learningOutcome:
        "Describe soil preparation, sowing, manure, irrigation, weeding, harvesting, and storage, and distinguish manure from fertiliser.",
    },
    {
      chapter: "Microorganisms",
      title: "Microorganisms: friend and foe",
      learningOutcome:
        "Give examples of useful and harmful microorganisms, including curd, bread, nitrogen fixation, and disease carriers.",
    },
  ],
  mcq: [
    {
      topic: 0,
      stem: "Loosening the soil before sowing is called",
      correct: "ploughing",
      wrong: ["winnowing", "harvesting", "pasteurisation"],
      explanation: "Ploughing or tilling loosens the soil.",
    },
    {
      topic: 0,
      stem: "Manure differs from a chemical fertiliser because manure",
      correct: "is natural and adds humus to the soil",
      wrong: [
        "contains only one factory-made salt",
        "is never used on crops",
        "kills every microorganism",
      ],
      explanation: "Manure is organic and improves soil structure.",
    },
    {
      topic: 0,
      stem: "Kharif crops are generally sown in",
      correct: "the rainy season",
      wrong: ["winter", "a sealed store", "only snow"],
      explanation: "Kharif crops such as paddy are sown with the monsoon.",
    },
    {
      topic: 0,
      stem: "Winnowing separates grain from chaff by using",
      correct: "wind",
      wrong: ["a magnet", "boiling water", "a microscope"],
      explanation: "Wind blows away the lighter chaff.",
    },
    {
      topic: 0,
      stem: "Removing unwanted plants from a field is called",
      correct: "weeding",
      wrong: ["irrigation", "threshing", "pasteurisation"],
      explanation: "Weeds compete with the crop. Removing them is weeding.",
    },
    {
      topic: 0,
      stem: "Rabi crops are generally sown in",
      correct: "winter",
      wrong: ["the rainy season", "a sealed jar", "only during harvest"],
      explanation: "Rabi crops such as wheat are sown in winter.",
    },
    {
      topic: 1,
      stem: "The microorganism used to turn milk into curd is",
      correct: "Lactobacillus",
      wrong: ["Plasmodium", "HIV", "the female Anopheles mosquito"],
      explanation: "Lactobacillus converts lactose and sours milk into curd.",
    },
    {
      topic: 1,
      stem: "Rhizobium in the roots of legumes helps by",
      correct: "fixing nitrogen",
      wrong: ["producing light", "causing malaria", "removing all water"],
      explanation: "Rhizobium converts atmospheric nitrogen into a form plants can use.",
    },
    {
      topic: 1,
      stem: "The carrier of the parasite that causes malaria is the",
      correct: "female Anopheles mosquito",
      wrong: ["housefly", "earthworm", "yeast"],
      explanation: "The female Anopheles mosquito transmits Plasmodium.",
    },
    {
      topic: 1,
      stem: "Yeast makes dough rise because it releases",
      correct: "carbon dioxide",
      wrong: ["liquid nitrogen", "chlorine", "mercury"],
      explanation: "Fermentation releases carbon dioxide, which makes the dough porous.",
    },
    {
      topic: 1,
      stem: "Penicillin is obtained from",
      correct: "a fungus",
      wrong: ["a virus", "a housefly", "a fertiliser"],
      explanation: "Alexander Fleming found penicillin in the fungus Penicillium.",
    },
    {
      topic: 1,
      stem: "Heating milk to kill many harmful microbes, then cooling it quickly, is called",
      correct: "pasteurisation",
      wrong: ["ploughing", "winnowing", "nitrogen fixation"],
      explanation: "Pasteurisation makes milk safer without boiling it dry.",
    },
  ] satisfies (BankMcq & { topic: number })[],
  short: [
    {
      topic: 0,
      marks: 3,
      stem: "List four steps, in a sensible order, from preparing a field to storing the grain.",
      answerKey:
        "Preparation of soil, sowing, adding manure or fertiliser and irrigation, protection from weeds, harvesting, and storage.",
      explanation: "Any four of the standard crop-production steps, in order, are acceptable.",
    },
    {
      topic: 1,
      marks: 3,
      stem: "Give two differences between antibiotics and vaccines.",
      answerKey:
        "Antibiotics treat an infection, often bacterial, after a person is ill. Vaccines are given beforehand so the body builds immunity.",
      explanation: "One is a treatment. The other is prevention.",
    },
    {
      topic: 0,
      marks: 3,
      stem: "Why is drip irrigation useful for a crop in a dry region?",
      answerKey:
        "It delivers water drop by drop at the roots, so less water is wasted and the soil stays moist where the plant needs it.",
      explanation: "The point is saving water and reaching the roots.",
    },
    {
      topic: 1,
      marks: 3,
      stem: "Name one disease caused by a microorganism and the organism that carries it to people.",
      answerKey:
        "Malaria is caused by Plasmodium and is carried by the female Anopheles mosquito.",
      explanation: "A disease plus its carrier is enough. Cholera carried by contaminated water is also acceptable.",
    },
  ] satisfies (BankWritten & { topic: number })[],
  long: [
    {
      topic: 1,
      marks: 5,
      stem: "Explain how microorganisms can be useful and harmful. Give two examples of each.",
      answerKey:
        "Useful examples include Lactobacillus in curd and yeast in bread, or Rhizobium fixing nitrogen. Harmful examples include Plasmodium causing malaria and bacteria spoiling food.",
      explanation: "Two genuine uses and two genuine harms are enough.",
      rubric: [
        {
          name: "Useful examples",
          maximumMarks: 2,
          detail: "Gives two real uses such as curd, bread, nitrogen fixation, or antibiotics.",
        },
        {
          name: "Harmful examples",
          maximumMarks: 2,
          detail: "Gives two real harms such as disease or food spoilage.",
        },
        {
          name: "Clear distinction",
          maximumMarks: 1,
          detail: "Separates useful activity from harm.",
        },
      ],
    },
  ] satisfies (BankWritten & { topic: number })[],
}

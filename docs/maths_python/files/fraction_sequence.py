from fractions import Fraction

def generate_rational_sequence(denom, start, end, step):
    sequence = []
    for i in range(start, end, step):
        sequence.append(Fraction(i, denom))
    return sequence

sequence = generate_rational_sequence(3, 1, 11, 1)
print("Generated sequence:", [str(num) for num in sequence])

# Find the gap between the integers in the sequence
positions = [n for n, num in enumerate(sequence, start=1) if num.denominator == 1]
gap = positions[1] - positions[0]
ordinals = {2: "second", 3: "third", 4: "fourth", 5: "fifth"}
print(f"The pattern is: Every {ordinals.get(gap, str(gap) + 'th')} number is an integer.")
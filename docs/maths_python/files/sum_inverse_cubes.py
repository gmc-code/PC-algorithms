"""calculate sum of inverse cubes (approaches Apery's constant, 1.2020569...)
"""

def sum_inverse_cubes(n):
    sum = 0
    for num in range(1, n  + 1):
        sum += 1/num**3
    return sum


for x in [10, 100, 1000, 10000, 100000]:
    print(x, f'{sum_inverse_cubes(x):6f}', end="; ")

    
    
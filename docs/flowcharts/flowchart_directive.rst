=================================================
Flowchart directive
=================================================

| The ``flowchart`` directive draws a flowchart from pseudocode.
| Point at a line of pseudocode to see its shape light up, and point at a shape to see its line.

----

Step through
----------------------------------------

| Press **Step** to move through the algorithm one shape at a time.
| Type a value when the algorithm asks for input.

.. flowchart::
    :title: Positive or not?

    ALGORITHM positiveOrNot()

    BEGIN
        INPUT number
        IF number > 0 THEN
            PRINT number + " is positive."
        ELSE
            PRINT number + " is not positive."
        ENDIF
    END

----

Process
----------------------------------------

| ``:inputs:`` puts starting values in the input boxes.
| ``// text`` at the end of a line sets the text in that shape.

.. flowchart::
    :title: Area of a rectangle
    :inputs: 5, 3

    ALGORITHM rectangleArea()

    BEGIN
        INPUT l, w
        A  ←  l * w      // Calculate A = l x w
        PRINT A
    END

----

ELSEIF
----------------------------------------

.. flowchart::
    :title: Triangles by angles

    ALGORITHM triangleAngleType()

    BEGIN
        INPUT angleA, angleB, angleC

        IF angleA + angleB + angleC ≠ 180 THEN
            PRINT "Not a valid triangle."
        ELSEIF angleA < 90 AND angleB < 90 AND angleC < 90 THEN
            PRINT "Acute triangle."
        ELSEIF angleA = 90 OR angleB = 90 OR angleC = 90 THEN
            PRINT "Right triangle."
        ELSE
            PRINT "Obtuse triangle."
        ENDIF
    END

----

Fill in the blanks
----------------------------------------

| ``:mode: blanks`` hides the text in the shapes.
| ``:blank: decisions`` hides only the decisions.

.. flowchart::
    :mode: blanks
    :blank: decisions
    :title: Triangles by sides

    ALGORITHM triangleType()

    BEGIN
        INPUT sideA, sideB, sideC
        IF sideA = sideB AND sideB = sideC THEN
            PRINT "Equilateral triangle."
        ELSEIF sideA = sideB OR sideB = sideC OR sideA = sideC THEN
            PRINT "Isosceles triangle."
        ELSE
            PRINT "Scalene triangle."
        ENDIF
    END

| With no ``:blank:`` option, every shape except Start and End is emptied.

.. flowchart::
    :mode: blanks
    :answers:

    BEGIN
        INPUT number
        IF number > 0 THEN
            PRINT number + " is positive."
        ELSE
            PRINT number + " is not positive."
        ENDIF
    END

| ``:entry: type`` has students type the text instead of dragging labels.

.. flowchart::
    :mode: blanks
    :entry: type
    :blank: process

    BEGIN
        INPUT l
        A ← l * l
        OUTPUT A
    END

----

Loops
----------------------------------------

.. flowchart::
    :title: WHILE

    BEGIN
        num ← 1
        WHILE num < 10
            PRINT num
            num ← num + 2
        ENDWHILE
    END

.. flowchart::
    :title: FOR

    BEGIN
        FOR i ← 0 TO 3
            PRINT i
        NEXT i
    END

.. flowchart::
    :title: REPEAT UNTIL

    BEGIN
        num ← 1
        REPEAT
            PRINT num
            num ← num + 2
        UNTIL num > 9
    END

----

Nested selection
----------------------------------------

.. flowchart::

    BEGIN
        scoreA ← 38
        scoreB ← 35
        IF scoreA > scoreB THEN
            IF scoreA - scoreB > 14 THEN
                PRINT "A won easily."
            ELSE
                PRINT "A won."
            ENDIF
        ELSEIF scoreB > scoreA THEN
            IF scoreB - scoreA > 14 THEN
                PRINT "B won easily."
            ELSE
                PRINT "B won."
            ENDIF
        ELSE
            PRINT "A drew with B."
        ENDIF
    END

----

CASE
----------------------------------------

.. flowchart::

    BEGIN
        INPUT grade
        CASE grade OF
            "A+", "A", "B+", "B", "C+", "C":
                PRINT "Acceptable standard."
            "D+", "D", "NP", "UG":
                PRINT "Retest required."
            OTHERWISE:
                PRINT "Not a valid grade"
        ENDCASE
    END

----

View only
----------------------------------------

| Pseudocode written in plain English cannot be run, so it is drawn without the Step buttons.

.. flowchart::

    BEGIN
        INPUT a number between 1 and 10
        Multiply by 3
        Add 18
        Multiply by 3
        PRINT all the digits but 1
    END

----

Draw it yourself
----------------------------------------

| ``:mode: draw`` gives students a drawing area and a palette of shapes.
| The pseudocode is the answer. It stays hidden until the flowchart is correct.
| Click or drag a shape from the palette, drag a label onto it, then drag from a dot on the shape to another shape to draw an arrow.
| Click the label on a decision's arrow to switch it between Yes and No.

.. flowchart::
    :mode: draw
    :answers:

    BEGIN
        INPUT number
        IF number > 0 THEN
            PRINT number + " is positive."
        ELSE
            PRINT number + " is not positive."
        ENDIF
    END

| ``:show-code:`` shows the pseudocode, for turning pseudocode into a flowchart.
| ``:entry: type`` has students type the text: double-click a shape, or select it and press **Edit text**.

.. flowchart::
    :mode: draw
    :show-code:
    :entry: type

    BEGIN
        INPUT l
        A ← l * l
        OUTPUT A
    END

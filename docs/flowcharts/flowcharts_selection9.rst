=================================================
Flowcharts Challenge 1
=================================================


.. admonition:: Tasks

    #. Draw a flowchart to output either a square, a rhombus or a rectangle from user input for the variables hasAllRightAngles and hasAllSidesEqual. Assume the shape is always a square, a rhombus or a rectangle.

    .. flowchart::
        :mode: draw
        :title: Classify rhombus, square, rectangle

        BEGIN
            INPUT hasAllRightAngles, hasAllSidesEqual
            IF hasAllRightAngles = TRUE THEN
                IF hasAllSidesEqual = TRUE THEN
                    PRINT "square"
                ELSE
                    PRINT "rectangle"
                ENDIF
            ELSE
                PRINT "rhombus"
            ENDIF
        END

    .. dropdown::
        :icon: codescan
        :color: primary
        :class-container: sd-dropdown-container

        .. tab-set::

            .. tab-item:: Q1


                .. image:: drawio_files/selection/challenge_1.png
                    :scale: 60 %
                    :align: center



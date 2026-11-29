=================================================
Flowcharts Challenge 2
=================================================


.. admonition:: Tasks

    #. Draw a flowchart to output either a rhombus or a parallelogram or other quadrilateral from user input for the variables hasParallelSides and hasAllSidesEqual. hasParallelSides is True only if both pairs of opposite sides are parallel.


    .. flowchart::
        :mode: draw
        :title: Classify rhombus, parallelogram and others

        BEGIN
            INPUT hasParallelSides, hasAllSidesEqual
            IF hasParallelSides = TRUE THEN
                IF hasAllSidesEqual = TRUE THEN
                    PRINT "rhombus"
                ELSE
                    PRINT "parallelogram"
                ENDIF
            ELSE
                PRINT "other quadrilaterals"
            ENDIF
        END

    .. dropdown::
        :icon: codescan
        :color: primary
        :class-container: sd-dropdown-container

        .. tab-set::

            .. tab-item:: Q1


                .. image:: drawio_files/selection/challenge_2.png
                    :scale: 60 %
                    :align: center


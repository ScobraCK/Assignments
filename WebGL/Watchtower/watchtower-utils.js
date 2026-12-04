/*
 * Setters and other helper functions for program, attributes, uniforms
 */
// create program and get locs
function createProgram(gl, vertexShader, fragmentShader, texture=false, instanced=false) {
    const programData = {};
    programData.program = initShaders(gl, vertexShader, fragmentShader);
    
    const locs = {};
    // attribute locs
    locs.vPosition = gl.getAttribLocation(programData.program, "vPosition");
    locs.vNormal = gl.getAttribLocation(programData.program, "vNormal");
    
    // uniform locs
    locs.viewMatrix = gl.getUniformLocation(programData.program, "viewMatrix");
    locs.projectionMatrix = gl.getUniformLocation(programData.program, "projectionMatrix");
    locs.lightPosition = gl.getUniformLocation(programData.program, "lightPosition");
    locs.ambient = gl.getUniformLocation(programData.program, "ambient");
    locs.diffuse = gl.getUniformLocation(programData.program, "diffuse");
    locs.specular = gl.getUniformLocation(programData.program, "specular");
    locs.shininess = gl.getUniformLocation(programData.program, "shininess");

    // texture locs
    if (texture) {
        locs.vTexCoord = gl.getAttribLocation(programData.program, "vTexCoord");
        locs.texMap = gl.getUniformLocation(programData.program, "texMap");
    }

    // world matrix is defined as attribute for instanced drawing shader
    if (instanced) {
        locs.vWorld = gl.getAttribLocation(programData.program, "vWorld");
    } else {
        locs.worldMatrix = gl.getUniformLocation(programData.program, "worldMatrix");
    }

    programData.locs = locs;
    return programData;
}

// create buffer and upload vertex data
function createBuffer(gl, arrayData) {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, flatten(arrayData), gl.STATIC_DRAW);
    return buffer;
}

// create texture and upload texture data
function createTexture(gl, image) {
    // check for power of 2 for mipmap
    function isPowerOf2(value) {
        return (value & (value - 1)) === 0;
    }
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    

    if (isPowerOf2(image.width) && isPowerOf2(image.height)) {
        gl.generateMipmap( gl.TEXTURE_2D );
        gl.texParameteri( gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_LINEAR );
        gl.texParameteri( gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST );
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    } else {  // non power of 2 
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    }
    
    return texture;
}

function setAttributes(gl, programData, buffers) {
    // vPosition
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers.vBuffer);
    gl.vertexAttribPointer(programData.locs.vPosition, 4, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(programData.locs.vPosition);

    // vNormal
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers.nBuffer);
    gl.vertexAttribPointer(programData.locs.vNormal, 4, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(programData.locs.vNormal);

    // vTexCoord
    if (buffers.tBuffer != undefined) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffers.tBuffer);
        gl.vertexAttribPointer(programData.locs.vTexCoord, 2, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(programData.locs.vTexCoord);
    }
}

// only set once per program switch 
function setGlobalUniforms(gl, programData, view, projection, lightPosition) {
    gl.uniformMatrix4fv(programData.locs.projectionMatrix, false, flatten(projection));
    gl.uniformMatrix4fv(programData.locs.viewMatrix, false, flatten(view));
    gl.uniform4fv(programData.locs.lightPosition, flatten(lightPosition));
}

function setUniforms(gl, programData, uniforms) {
    if (!uniforms) return;

    if (uniforms.worldMatrix !== undefined) {
        gl.uniformMatrix4fv( programData.locs.worldMatrix, false, flatten(uniforms.worldMatrix) );
    }
    if (uniforms.ambient !== undefined) {
        gl.uniform4fv( programData.locs.ambient, uniforms.ambient );
    }
    if (uniforms.diffuse !== undefined) {
        gl.uniform4fv( programData.locs.diffuse, uniforms.diffuse );
    }
    if (uniforms.specular !== undefined) {
        gl.uniform4fv( programData.locs.specular, uniforms.specular );
    }
    if (uniforms.shininess !== undefined) {
        gl.uniform1f( programData.locs.shininess, uniforms.shininess );
    }
}

function setTexture(gl, programData, texture) {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(programData.locs.texMap, 0);
}

// mat4 attribute is set as 4 attributes
// https://webglfundamentals.org/webgl/lessons/webgl-instanced-drawing.html
function setInstancedBuffer(gl, ext, programData, buffer) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);

    const vWorldLoc = programData.locs.vWorld;
    // mat4 is 4 attribute slots
    for (let i = 0; i < 4; i++) {
        const loc = vWorldLoc + i
        gl.enableVertexAttribArray(loc);  // 
        gl.vertexAttribPointer(
            loc,  
            4,
            gl.FLOAT,    
            false,
            16 * 4,  // stride, bytes per matrix
            i * 16  // offset in buffer, 4 floats per row 4 bytes per float
        )
        // this line says this attribute only changes for each 1 instance
        ext.vertexAttribDivisorANGLE(loc, 1);
    }
}